# Stage 4: payments (collecting and holding the money)

## 1. Add these lines to .env.local (then restart `npm run dev`)

```
# Server-only key. Supabase dashboard > Project Settings > API Keys > "secret" key. NEVER share it or put NEXT_PUBLIC in front.
SUPABASE_SECRET_KEY=paste-your-secret-key-here

# Practice checkout (no Flutterwave needed). Use this first.
PAYMENT_MODE=simulated
```

To use real Flutterwave TEST mode later, change to:

```
PAYMENT_MODE=flutterwave
FLW_SECRET_KEY=your-flutterwave-TEST-secret-key
FLW_WEBHOOK_SECRET_HASH=any-long-random-text-you-choose
```

In the Flutterwave dashboard (Test mode on) set the webhook URL to `https://YOUR-SITE/api/flutterwave/webhook`
and the same secret hash. The webhook cannot reach `localhost`, but the redirect after checkout still works locally.

## 2. Before going live
Never leave `PAYMENT_MODE=simulated` on a live site. Use live Flutterwave keys only after your business is approved.

## 3. What happens
Customer taps Pay -> the database sets the amount (price + 10% fee) -> checkout -> the server asks Flutterwave
what really happened -> the database records it and the booking becomes "Paid". Payouts to vendors come in the next stage.
