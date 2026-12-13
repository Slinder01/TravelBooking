import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import Stripe from 'stripe';
import { PaymentsController } from '../src/payments/payments.controller';
import { PaymentsService } from '../src/payments/payments.service';
import { FlightsController } from '../src/flights/flights.controller';
import { FlightsService } from '../src/flights/flights.service';
import { SearchFlightsDto } from '../src/flights/dtos/search-flights.dto';
import { resolvePassengerCounts } from '../src/flight-bookings/utils/passenger-pricing.util';

describe('Flight search HTTP contract', () => {
  it('validates typed travelers without requiring a duplicate seated count', async () => {
    const module = await Test.createTestingModule({
      controllers: [FlightsController],
      providers: [{
        provide: FlightsService,
        useValue: { search: (query: SearchFlightsDto) => resolvePassengerCounts(query) },
      }],
    }).compile();
    const app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    try {
      const route = '/api/flights/search?origin=CAI&destination=LXR&departureDate=2030-01-01&adults=1&children=1';
      const http = request(app.getHttpServer());
      await http.get(route).expect(200).expect(({ body }) => expect(body.seatedCount).toBe(2));
      await http.get(route + '&passengers=1').expect(400);
      await http.get(route + '&infants=2').expect(400);
    } finally {
      await app.close();
    }
  });
});

describe('Payment webhook HTTP contract', () => {
  it('checks the original body before dispatching a signed event', async () => {
    const originalSecret = process.env.STRIPE_WEBHOOK_SECRET;
    const secret = 'whsec_local_http_fixture';
    const stripe = new Stripe('sk_test_local_http_fixture');
    const payload = JSON.stringify({
      type: 'payment_intent.canceled', data: { object: { id: 'pi_local_fixture' } },
    }, null, 2);
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    const received: string[] = [];
    const payments = new PaymentsService({
      findOneAndUpdate: async (filter: { stripePaymentIntentId: string }) => {
        received.push(filter.stripePaymentIntentId);
      },
    } as never, null!, null!, null!, null!);
    const module = await Test.createTestingModule({
      controllers: [PaymentsController],
      providers: [{ provide: PaymentsService, useValue: payments }],
    }).compile();
    const app = module.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    try {
      process.env.STRIPE_WEBHOOK_SECRET = secret;
      await app.init();
      const send = (body: string) => request(app.getHttpServer())
        .post('/api/payments/webhook').type('application/json')
        .set('stripe-signature', header).send(body);
      await send(payload + ' ').expect(400);
      expect(received).toEqual([]);
      await send(payload).expect(201, { received: true });
      expect(received).toEqual(['pi_local_fixture']);
    } finally {
      if (originalSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
      else process.env.STRIPE_WEBHOOK_SECRET = originalSecret;
      await app.close();
    }
  });
});
