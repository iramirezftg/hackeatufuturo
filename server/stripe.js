import Stripe from 'stripe';
import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_mock');
const prisma = new PrismaClient();

export const createCheckoutSession = async (req, res) => {
  const { planId, planName, amount, paymentMethod, isISA } = req.body;
  const user = req.user;

  if (!planId) {
    return res.status(400).json({ error: 'ID de plan requerido.' });
  }

  // If it's an ISA (Income Share Agreement), we don't charge upfront
  if (isISA) {
    try {
      const transaction = await prisma.transaction.create({
        data: {
          userId: user.id,
          planId: planId,
          planName: planName || 'Acuerdo de Ingresos Compartidos (ISA)',
          amount: 0,
          paymentMethod: 'Acuerdo de Ingresos Compartidos (ISA)',
          currency: 'MXN',
          status: 'completed',
        }
      });

      const updatedUser = await prisma.user.update({
        where: { id: user.id },
        data: { plan: planId }
      });

      const { password: _, ...userWithoutPass } = updatedUser;
      return res.json({
        success: true,
        message: '¡Solicitud de Pago Diferido Aprobada!',
        transaction,
        user: userWithoutPass
      });
    } catch (error) {
      return res.status(500).json({ error: 'Error procesando el ISA.' });
    }
  }

  // Real Stripe Payment
  if (!process.env.STRIPE_SECRET_KEY) {
    console.warn("STRIPE_SECRET_KEY no está configurada. Usando Mock de Checkout.");
    try {
      const transaction = await prisma.transaction.create({
        data: {
          userId: user.id,
          planId: planId,
          planName: planName || `Plan ${planId.toUpperCase()} Hackea Tu Futuro`,
          amount: amount || 999,
          paymentMethod: 'Stripe (Mock)',
          currency: 'MXN',
          status: 'completed',
        }
      });

      const updatedUser = await prisma.user.update({
        where: { id: user.id },
        data: { plan: planId }
      });

      const { password: _, ...userWithoutPass } = updatedUser;
      return res.json({
        success: true,
        message: 'Pago procesado exitosamente (MOCK)',
        transaction,
        user: userWithoutPass,
        mockRedirectUrl: '/' // En un entorno real redirigiríamos a la URL de Stripe
      });
    } catch (error) {
      return res.status(500).json({ error: 'Error en el mock de pago.' });
    }
  }

  try {
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      customer_email: user.email,
      line_items: [
        {
          price_data: {
            currency: 'mxn',
            product_data: {
              name: planName || 'Hackea Tu Futuro Premium',
              description: 'Acceso a todos los módulos y mentorías',
            },
            unit_amount: (amount || 999) * 100, // Stripe expects amounts in cents
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      success_url: `http://localhost:3000/?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `http://localhost:3000/?payment=cancelled`,
      metadata: {
        userId: user.id,
        planId: planId,
      }
    });

    return res.json({ url: session.url });
  } catch (error) {
    console.error('Stripe Checkout Error:', error);
    return res.status(500).json({ error: 'Error creando la sesión de pago.' });
  }
};

export const stripeWebhook = async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;

  if (endpointSecret) {
    try {
      event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
    } catch (err) {
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }
  } else {
    // Si no hay webhook secret, confiamos en el body para dev
    event = req.body;
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const userId = session.metadata.userId;
    const planId = session.metadata.planId;

    try {
      await prisma.transaction.create({
        data: {
          userId: userId,
          planId: planId,
          planName: `Plan ${planId.toUpperCase()}`,
          amount: session.amount_total / 100,
          paymentMethod: 'Stripe',
          currency: 'MXN',
          status: 'completed',
          receiptUrl: session.payment_intent,
        }
      });

      await prisma.user.update({
        where: { id: userId },
        data: { plan: planId }
      });

    } catch (error) {
      console.error('Webhook DB Update Error:', error);
    }
  }

  res.status(200).json({ received: true });
};
