const crypto = require('crypto');

// In-memory OTP storage: Map<epic, { otpHash, salt, demoOtp, expiresAt, attempts }>
const otpStore = new Map();

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS = 5;

function hashOtp(otp, salt) {
  return crypto.createHash('sha256').update(`VOTE_SYS_V1|OTP|${salt}|${otp}`).digest();
}

function isDemoOtpEnabled() {
  const raw = String(process.env.ALLOW_DEMO_OTP || '').trim().replace(/^['"]|['"]$/g, '').toLowerCase();
  if (raw === 'true' || raw === '1' || raw === 'yes') return true;
  if (raw === 'false' || raw === '0' || raw === 'no') return false;
  // Enable demo OTP when not in production, or when no SMS provider is configured in cloud deployments
  return process.env.NODE_ENV !== 'production' || !process.env.SMS_API_KEY;
}

const OtpService = {
  isDemoOtpEnabled,

  /**
   * Generates and stores a salted SHA-256 hash of a 6-digit cryptographic OTP.
   */
  generateOtp: (epic) => {
    const cleanEpic = epic.toUpperCase().trim();
    const randomOtp = crypto.randomInt(100000, 999999).toString();
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = hashOtp(randomOtp, salt);

    const allowDemoOtp = isDemoOtpEnabled();
    otpStore.set(cleanEpic, {
      otpHash,
      salt,
      demoOtpHash: allowDemoOtp ? hashOtp('123456', salt) : null,
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
    });

    return {
      otp: randomOtp,
      demoOtp: allowDemoOtp ? '123456' : null,
      expiresInSeconds: OTP_TTL_MS / 1000,
    };
  },

  /**
   * Verifies the submitted OTP using constant-time SHA-256 comparison.
   */
  verifyOtp: (epic, submittedOtp) => {
    const cleanEpic = epic.toUpperCase().trim();
    const entry = otpStore.get(cleanEpic);

    if (!entry) {
      return { valid: false, message: 'No OTP requested for this EPIC number or session expired.' };
    }
    if (Date.now() > entry.expiresAt) {
      otpStore.delete(cleanEpic);
      return { valid: false, message: 'OTP has expired. Please request a new OTP.' };
    }
    if (entry.attempts >= MAX_ATTEMPTS) {
      otpStore.delete(cleanEpic);
      return { valid: false, message: 'Maximum verification attempts exceeded. Please request a new OTP.' };
    }

    entry.attempts += 1;
    const submittedHash = hashOtp(String(submittedOtp).trim(), entry.salt);
    const matchesReal = crypto.timingSafeEqual(submittedHash, entry.otpHash);
    const matchesDemo = entry.demoOtpHash ? crypto.timingSafeEqual(submittedHash, entry.demoOtpHash) : false;

    if (matchesReal || matchesDemo) {
      otpStore.delete(cleanEpic);
      return { valid: true };
    }

    return { valid: false, message: 'Invalid OTP. Please check your verification code and try again.' };
  },
};

module.exports = OtpService;
