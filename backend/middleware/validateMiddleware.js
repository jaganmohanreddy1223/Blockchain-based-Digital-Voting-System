const validateMiddleware = {
  validateRegister: (req, res, next) => {
    const { fullName, epic, aadhaarLast4, constituency, department, email, collegeName, yearOfStudy } = req.body;
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Full name (at least 2 characters) is required.',
      });
    }
    if (!epic || typeof epic !== 'string' || epic.trim().length < 3) {
      return res.status(400).json({
        success: false,
        message: 'A valid Student ID / Roll Number / EPIC (min 3 characters) is required.',
      });
    }
    if (!aadhaarLast4 || typeof aadhaarLast4 !== 'string' || aadhaarLast4.trim().length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Verification PIN / password / last 4 digits (min 4 characters) is required.',
      });
    }
    const resolvedConstituency = (constituency || department || 'Classroom Election').trim();
    if (email && (typeof email !== 'string' || !email.includes('@'))) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid college email address.',
      });
    }

    req.body.fullName = fullName.trim();
    req.body.epic = epic.trim().toUpperCase();
    req.body.aadhaarLast4 = aadhaarLast4.trim();
    req.body.constituency = resolvedConstituency;
    req.body.collegeName = typeof collegeName === 'string' ? collegeName.trim() : '';
    req.body.department = typeof department === 'string' ? department.trim() : '';
    req.body.yearOfStudy = typeof yearOfStudy === 'string' ? yearOfStudy.trim() : '';
    req.body.email = typeof email === 'string' ? email.trim().toLowerCase() : '';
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

  validateAdminLogin: (req, res, next) => {
    const { username, password } = req.body;
    if (!username || typeof username !== 'string' || username.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Admin username is required.',
      });
    }
    if (!password || typeof password !== 'string' || password.length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Admin password is required.',
      });
    }
    req.body.username = username.trim().toLowerCase();
    next();
  },

  validateCreateAdminUser: (req, res, next) => {
    const { username, fullName, email, role, password } = req.body;
    const validRoles = ['super_admin', 'election_officer', 'auditor'];

    if (!username || typeof username !== 'string' || !/^[a-zA-Z0-9_.-]{3,32}$/.test(username.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Username must be 3-32 characters (letters, numbers, _, ., -).',
      });
    }
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Full name (at least 2 characters) is required.',
      });
    }
    if (role && !validRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: `Invalid role. Must be one of: ${validRoles.join(', ')}.`,
      });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters.',
      });
    }

    req.body.username = username.trim().toLowerCase();
    req.body.fullName = fullName.trim();
    req.body.email = typeof email === 'string' ? email.trim().toLowerCase() : '';
    req.body.role = role || 'election_officer';
    next();
  },

  validateUpdateAdminUser: (req, res, next) => {
    const { fullName, email, role, isActive, password } = req.body;
    const validRoles = ['super_admin', 'election_officer', 'auditor'];

    if (fullName !== undefined && (typeof fullName !== 'string' || fullName.trim().length < 2)) {
      return res.status(400).json({ success: false, message: 'Full name must be at least 2 characters.' });
    }
    if (role !== undefined && !validRoles.includes(role)) {
      return res.status(400).json({ success: false, message: `Invalid role. Must be one of: ${validRoles.join(', ')}.` });
    }
    if (isActive !== undefined && typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isActive must be a boolean.' });
    }
    if (password !== undefined && (typeof password !== 'string' || password.length < 6)) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
    }
    if (email !== undefined && typeof email !== 'string') {
      return res.status(400).json({ success: false, message: 'Invalid email format.' });
    }
    next();
  },

  validateAdminUpdateVoter: (req, res, next) => {
    const { fullName, constituency, isWhitelisted } = req.body;
    if (fullName !== undefined && (typeof fullName !== 'string' || fullName.trim().length < 2)) {
      return res.status(400).json({ success: false, message: 'Full name must be at least 2 characters.' });
    }
    if (constituency !== undefined && (typeof constituency !== 'string' || constituency.trim().length < 2)) {
      return res.status(400).json({ success: false, message: 'Valid constituency is required.' });
    }
    if (isWhitelisted !== undefined && typeof isWhitelisted !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isWhitelisted must be a boolean.' });
    }
    next();
  },
};

module.exports = validateMiddleware;

