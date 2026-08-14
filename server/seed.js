import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.join(__dirname, 'db_data.json');

const prisma = new PrismaClient();

async function main() {
  console.log('Reading data from db_data.json...');
  const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));

  console.log('Seeding Users...');
  for (const user of data.users) {
    const hashedPassword = await bcrypt.hash(user.password, 10);
    await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      create: {
        id: user.id,
        name: user.name,
        email: user.email,
        password: hashedPassword,
        role: user.role,
        plan: user.plan,
        createdAt: new Date(user.createdAt),
        avatarUrl: user.avatarUrl,
        streakDays: user.streakDays,
        totalHours: user.totalHours,
      },
    });
  }

  console.log('Seeding Courses, Modules, and Lessons...');
  for (const course of data.courses) {
    await prisma.course.upsert({
      where: { id: course.id },
      update: {},
      create: {
        id: course.id,
        title: course.title,
        category: course.category,
        description: course.description,
        icon: course.icon,
        totalLessons: course.totalLessons,
        completedLessons: course.completedLessons,
        progressPercentage: course.progressPercentage,
        instructor: course.instructor,
        modules: {
          create: course.modules.map(mod => ({
            id: mod.id,
            title: mod.title,
            duration: mod.duration,
            lessons: {
              create: mod.lessons.map(lesson => ({
                id: lesson.id,
                title: lesson.title,
                duration: lesson.duration,
                completed: lesson.completed,
                videoUrl: lesson.videoUrl,
              }))
            }
          }))
        }
      }
    });
  }

  console.log('Seeding Mentors...');
  for (const mentor of data.mentors) {
    await prisma.mentor.upsert({
      where: { id: mentor.id },
      update: {},
      create: {
        id: mentor.id,
        name: mentor.name,
        role: mentor.role,
        expertise: JSON.stringify(mentor.expertise),
        avatar: mentor.avatar,
        availableTimes: JSON.stringify(mentor.availableTimes),
      }
    });
  }

  console.log('Seeding Transactions...');
  for (const tx of data.transactions) {
    const userExists = await prisma.user.findUnique({ where: { id: tx.userId } });
    if (userExists) {
      await prisma.transaction.upsert({
        where: { id: tx.id },
        update: {},
        create: {
          id: tx.id,
          userId: tx.userId,
          planId: tx.planId,
          planName: tx.planName,
          amount: tx.amount,
          currency: tx.currency,
          status: tx.status,
          paymentMethod: tx.paymentMethod,
          createdAt: new Date(tx.createdAt),
          receiptUrl: tx.receiptUrl,
        }
      });
    }
  }

  console.log('Seeding Bookings...');
  for (const booking of data.bookings) {
    const userExists = await prisma.user.findUnique({ where: { id: booking.userId } });
    const mentorExists = await prisma.mentor.findUnique({ where: { id: booking.mentorId } });
    if (userExists && mentorExists) {
      await prisma.booking.upsert({
        where: { id: booking.id },
        update: {},
        create: {
          id: booking.id,
          userId: booking.userId,
          mentorId: booking.mentorId,
          mentorName: booking.mentorName,
          dateTime: booking.dateTime,
          topic: booking.topic,
          status: booking.status,
          meetUrl: booking.meetUrl,
        }
      });
    }
  }

  console.log('Database seeded successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
