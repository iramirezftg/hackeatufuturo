import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { chatHandler, followupHandler, roadmapHandler } from './ai.js';
import { createCheckoutSession, stripeWebhook } from './stripe.js';
import { executeCodeHandler } from './codeSandbox.js';

dotenv.config();

const prisma = new PrismaClient();
const app = express();
const PORT = process.env.PORT || 3002;
const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key-for-dev-only';

app.use(cors());
app.use(express.json());

// ---------------- MIDDLEWARE ----------------

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) return res.status(401).json({ error: 'Token requerido' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Token inválido o expirado' });
    req.user = user;
    next();
  });
};

// ---------------- AUTH ENDPOINTS ----------------

// Register
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body;

  if (!email || !password || !name) {
    return res.status(400).json({ error: 'Todos los campos (nombre, email, contraseña) son obligatorios.' });
  }

  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(400).json({ error: 'Ya existe una cuenta con este correo electrónico.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`,
      }
    });

    const token = jwt.sign({ id: newUser.id, email: newUser.email }, JWT_SECRET, { expiresIn: '7d' });
    const { password: _, ...userWithoutPass } = newUser;
    
    return res.json({
      message: 'Usuario registrado exitosamente',
      user: userWithoutPass,
      token
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Error interno del servidor.' });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Proporciona correo y contraseña.' });
  }

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Credenciales inválidas. Verifica tu correo y contraseña.' });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Credenciales inválidas. Verifica tu correo y contraseña.' });
    }

    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    const { password: _, ...userWithoutPass } = user;

    return res.json({
      message: 'Inicio de sesión exitoso',
      user: userWithoutPass,
      token
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Error interno del servidor.' });
  }
});

// Verify Current User Session
app.get('/api/auth/me', authenticateToken, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) {
      return res.status(401).json({ error: 'Sesión no válida o expirada.' });
    }
    const { password: _, ...userWithoutPass } = user;
    return res.json({ user: userWithoutPass });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Error interno del servidor.' });
  }
});

// ---------------- PAYMENT ENDPOINTS ----------------

// Stripe Webhook (needs raw body if using signature validation, but for dev json is fine without secret)
app.post('/api/payments/webhook', stripeWebhook);

// Process Payment Checkout (Stripe Session)
app.post('/api/payments/checkout', authenticateToken, createCheckoutSession);

// Get User Payment History
app.get('/api/payments/history', authenticateToken, async (req, res) => {
  try {
    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' }
    });
    return res.json({ transactions });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Error cargando historial.' });
  }
});

// ---------------- STUDENT DASHBOARD ENDPOINTS ----------------

// Get Student Dashboard Data
app.get('/api/student/dashboard', authenticateToken, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(401).json({ error: 'No autorizado' });

    const coursesRaw = await prisma.course.findMany({
      include: {
        modules: {
          include: {
            lessons: true
          }
        }
      }
    });

    // Mentors
    const mentorsRaw = await prisma.mentor.findMany();
    const mentors = mentorsRaw.map(m => ({
      ...m,
      expertise: JSON.parse(m.expertise),
      availableTimes: JSON.parse(m.availableTimes)
    }));

    const bookings = await prisma.booking.findMany({
      where: { userId: req.user.id },
      orderBy: { dateTime: 'asc' }
    });

    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' }
    });

    const { password: _, ...userWithoutPass } = user;

    return res.json({
      user: userWithoutPass,
      courses: coursesRaw,
      mentors,
      bookings,
      transactions
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Error cargando dashboard.' });
  }
});

// Toggle Lesson Completion
app.post('/api/student/toggle-lesson', authenticateToken, async (req, res) => {
  const { lessonId } = req.body;
  if (!lessonId) {
    return res.status(400).json({ error: 'Lesson ID requerido' });
  }

  try {
    const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, include: { module: true } });
    if (!lesson) return res.status(404).json({ error: 'Lección no encontrada' });

    const updatedLesson = await prisma.lesson.update({
      where: { id: lessonId },
      data: { completed: !lesson.completed }
    });

    // Recalculate progress for the course
    const courseId = lesson.module.courseId;
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: { modules: { include: { lessons: true } } }
    });

    let total = 0;
    let completed = 0;
    course.modules.forEach(m => {
      m.lessons.forEach(l => {
        total++;
        if (l.completed) completed++;
      });
    });

    await prisma.course.update({
      where: { id: courseId },
      data: {
        totalLessons: total,
        completedLessons: completed,
        progressPercentage: Math.round((completed / total) * 100)
      }
    });

    return res.json({ success: true, lesson: updatedLesson });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Error actualizando lección.' });
  }
});

// Schedule Mentor 1-on-1 Call
app.post('/api/student/schedule-mentor', authenticateToken, async (req, res) => {
  const { mentorId, mentorName, dateTime, topic } = req.body;
  
  if (!mentorId || !dateTime) {
    return res.status(400).json({ error: 'Selecciona un mentor y horario.' });
  }

  try {
    const booking = await prisma.booking.create({
      data: {
        userId: req.user.id,
        mentorId,
        mentorName,
        dateTime,
        topic: topic || 'Sesión 1 a 1 de Mentoría Técnica',
        meetUrl: 'https://meet.google.com/hkt-fut-live'
      }
    });

    return res.json({
      success: true,
      message: 'Mentoría agendada con éxito',
      booking
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Error agendando mentoría.' });
  }
});

// ---------------- AI ENDPOINTS ----------------
app.post('/api/ai/chat', authenticateToken, chatHandler);
app.post('/api/ai/followup', authenticateToken, followupHandler);
app.post('/api/ai/roadmap', authenticateToken, roadmapHandler);

// ---------------- CODE SANDBOX ENDPOINTS ----------------
app.post('/api/code/execute', authenticateToken, executeCodeHandler);

// Start Express App
app.listen(PORT, () => {
  console.log(`Backend server active on http://localhost:${PORT}`);
});
