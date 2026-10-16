export const notFound = (req, res, next) => { const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`); error.statusCode = 404; next(error); };
export const errorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode || (err.name === 'ValidationError' ? 400 : 500);
  if (process.env.NODE_ENV !== 'production') console.error(err);
  res.status(statusCode).json({ success: false, message: err.isOperational ? err.message : statusCode === 500 ? 'An unexpected server error occurred.' : err.message, ...(err.errors && { errors: err.errors }) });
};
