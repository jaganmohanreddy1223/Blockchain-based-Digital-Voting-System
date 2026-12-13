const validateMiddleware = {
  validateRegister: (req, res, next) => {
    const { fullName, epic, aadhaarLast4, constituency } = req.body;
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Full name (at least 2 characters) is required.',
      });
    }
    if (!epic || typeof epic !== 'string' || epic.trim().length < 4) {
      return res.status(400).json({
        success: false,
        message: 'A valid National Voter ID (EPIC Number, min 4 characters) is required.',
      });
    }
    if (!aadhaarLast4 || typeof aadhaarLast4 !== 'string' || aadhaarLast4.trim().length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Registered mobile number or Aadhaar last 4 digits are required.',
      });
    }
    if (!constituency || typeof constituency !== 'string' || constituency.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Parliamentary constituency is required.',
      });
    }

    req.body.fullName = fullName.trim();
    req.body.epic = epic.trim().toUpperCase();
    req.body.aadhaarLast4 = aadhaarLast4.trim();
    req.body.constituency = constituency.trim();
    next();
  },

  validateEpicRequest: (req, res, next) => {
    const { epic } = req.body;
    if (!epic || typeof epic !== 'string' || epic.trim().length < 4) {
      return res.status(400).json({
        success: false,
        message: 'A valid National Voter ID (EPIC Number) is required.',
      });
    }
    req.body.epic = epic.trim().toUpperCase();
    next();
  },

  validateOtpVerification: (req, res, next) => {
    const { epic, otp } = req.body;
    if (!epic || typeof epic !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'EPIC number is required.',
      });
    }
    if (!otp || typeof otp !== 'string' || otp.trim().length !== 6) {
      return res.status(400).json({
        success: false,
        message: 'A 6-digit numeric OTP is required.',
      });
    }
    req.body.epic = epic.trim().toUpperCase();
    req.body.otp = otp.trim();
    next();
  },

  validateCastVote: (req, res, next) => {
    const { candidateId } = req.body;
    const num = Number(candidateId);
    if (!candidateId || isNaN(num) || num <= 0) {
      return res.status(400).json({
        success: false,
        message: 'A valid positive numerical candidate ID is required.',
      });
    }
    req.body.candidateId = num;
    next();
  },
};

module.exports = validateMiddleware;

