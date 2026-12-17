export const mockAuth = (req, res, next) => {
  // Sementara membaca ID dari header HTTP untuk mempermudah testing Postman/Frontend
  req.userId = req.headers["x-user-id"] || null;
  req.merchantId = req.headers["x-merchant-id"] || null;
  next();
};
