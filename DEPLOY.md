# Hosting: MongoDB Atlas + Render (server) + Vercel (client)

1. Push the project to GitHub. Do not commit `.env` files.
2. **Atlas**: create a free cluster and a database user. Under Network Access allow `0.0.0.0/0`. Copy the connection string and add `/connectsphere` before the `?`.
3. **Render** > New > Web Service. Root Directory `server`, Build `npm install`, Start `npm start`.
   Environment: `MONGO_URI`, `JWT_SECRET` (long random text), `CLIENT_URL` (set in step 5), `GOOGLE_CLIENT_ID`.
4. **Vercel** > Add New Project. Root Directory `client`, framework Vite.
   Environment: `VITE_API_URL` = your Render URL with no trailing slash, `VITE_GOOGLE_CLIENT_ID`.
5. Set Render `CLIENT_URL` to the Vercel URL with no trailing slash, then redeploy.
6. **Google sign-in**: Google Cloud Console > APIs & Services > Credentials > OAuth client ID (Web application).
   Authorized JavaScript origins: `http://localhost:5173` and your Vercel URL. Use the same client ID in both places.

Notes: a free Render service sleeps when idle, so the first request is slow. Run one server instance only (rooms are held in memory).
Calls between different networks may need a TURN server added to the ICE settings in `client/src/pages/Room.jsx`.
