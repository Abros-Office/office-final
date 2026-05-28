# Deployment Guide

This guide explains how to host the Office Management System.

## 1. Hosting the Backend (Server)

The backend requires a Node.js environment and a MongoDB database.

### Recommended: [Render](https://render.com/) or [Railway](https://railway.app/)
1. Create a new "Web Service" and connect this GitHub repo.
2. Set the "Root Directory" to `server/`.
3. Set the "Build Command" to `npm install`.
4. Set the "Start Command" to `node server.js`.
5. Add the following **Environment Variables**:
   - `MONGODB_URI`: Your MongoDB connection string.
   - `PORT`: `5000` (or leave default).

## 2. Hosting the Frontend (Netlify)

1. Connect your repo to Netlify.
2. Set the "Base directory" to the root of the repo.
3. Set the "Build command" to `#` (leave empty, as there is no build step).
4. Set the "Publish directory" to `.` (the root directory).
5. **CRITICAL**: Once the backend is deployed, update the `netlify.toml` file's redirect URL:
   ```toml
   [[redirects]]
     from = "/api/*"
     to = "https://your-backend-app.onrender.com/api/:splat"
     status = 200
   ```

## 3. Maintenance and Tools

Utility scripts have been moved to the `scripts/` folder to keep the repository clean:
- `apply_arimo.js`
- `fix_fonts_safe.js`
- etc.

Archives of old files can be found in `scripts/archive/`.
