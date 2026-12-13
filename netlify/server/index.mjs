import gameServer from '../../lib/gameServer.js';

const { createFishingServer } = gameServer;

// Netlify Server detects the active HTTP server bound to process.env.PORT
// and forwards WebSocket upgrade requests (/ws) and API routes directly to it.
const server = createFishingServer({
  publicDir: null,
  dataDir: '/tmp/how-to-fish-data',
  serveStatic: false
});

const port = process.env.PORT || 3000;
server.listen(port, () => {
  console.log(`Simple Fishing Netlify Server listening on port ${port}`);
});
