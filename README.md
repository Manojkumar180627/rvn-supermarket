# RVN Supermarket

A responsive React + Vite supermarket e-commerce experience with Firebase Phone Authentication and Firestore profiles.

## Run locally

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env`, add Firebase web configuration values, and follow `FIREBASE_SETUP.md`. Real SMS OTP is not available until Firebase Phone Authentication is configured.

## Production build

```bash
npm run build
npm run preview
```

Features include customer login and registration, server-verified Firebase phone OTP, 2-minute resend countdown, Firestore profiles, product search and filtering, sorting, shopping cart, checkout, order history, account editing, Tamil/English switching, dark/light themes, notifications, and mobile navigation.
