// ==========================================================================
// EcoStep Full-Stack Server
// Express.js API Gateway & Static Asset Router
// ==========================================================================
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Controllers & Services
import { 
  handleUtilityBillOCR, 
  handleTimelineIngestion,
  handleTransportLogging,
  handleScope3Logging,
  getUserLogs,
  getUserBadges,
  triggerBadgeEvaluation
} from './controllers/logsController.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Resolve static pathing for ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' })); // support large base64 uploads for OCR
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// API Router Links
app.post('/api/logs/transport', handleTransportLogging);
app.post('/api/logs/ocr', handleUtilityBillOCR);
app.post('/api/logs/scope3', handleScope3Logging);
app.get('/api/logs', getUserLogs);
app.get('/api/badges', getUserBadges);
app.post('/api/logs/ingest/timeline', handleTimelineIngestion);
app.post('/api/badges/evaluate', triggerBadgeEvaluation);

// Serve static assets from Vite build output folder (dist) in production
const buildPath = path.join(__dirname, '../dist');
app.use(express.static(buildPath));

// Catch-all route to serve index.html for single-page applications
app.get('*', (req, res) => {
  res.sendFile(path.join(buildPath, 'index.html'), (err) => {
    if (err) {
      // Fallback if frontend has not been compiled yet
      res.status(200).send('EcoStep API Server is running. Frontend assets not built yet.');
    }
  });
});

app.listen(PORT, () => {
  console.log(`[EcoStep Server] Running on http://localhost:${PORT}`);
});
