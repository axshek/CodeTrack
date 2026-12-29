// server.js mounts these last so unmatched paths and thrown errors share the API format.
import mongoose from 'mongoose';

// End the chain if no router handled this URL.
export function notFound(req, res) {
  res.status(404).json({ error: 'Endpoint not found.' });
}

// Express identifies error handlers by all four arguments. Return safe details only.
export function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.code === 11000) return res.status(409).json({ error: 'This email is already registered.' });
  if (error instanceof mongoose.Error.VersionError || error instanceof mongoose.Error.DocumentNotFoundError) {
    return res.status(409).json({ error: 'Problem changed. Reload and try again.' });
  }
  if (error instanceof mongoose.Error.ValidationError || error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid fields or malformed JSON.' });
  }
  if (error.status === 413) return res.status(413).json({ error: 'Request too large.' });
  console.error('Request failed', error.name, error.code);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
}
