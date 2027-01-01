import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { USER_ROLES } from '../constants/index.js';

const savedAddressSchema = new mongoose.Schema(
  {
    recipientName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    street: { type: String, required: true, trim: true },
    apartment: { type: String, trim: true, default: '' },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    postalCode: { type: String, trim: true, default: '' },
    country: { type: String, required: true, trim: true, default: 'Pakistan' },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: {
      type: String,
      required() {
        return !this.googleId;
      },
      minlength: 6,
    },
    googleId: { type: String, unique: true, sparse: true },
    authProvider: {
      type: String,
      enum: ['local', 'google'],
      default: 'local',
    },
    phone: { type: String, trim: true },
    whatsappPhone: { type: String, unique: true, sparse: true, select: false },
    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      default: USER_ROLES.CUSTOMER,
    },
    status: {
      type: String,
      enum: ['active', 'suspended', 'pending_approval'],
      default: 'active',
    },
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' },
    manufacturerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Manufacturer' },
    companyName: { type: String, trim: true },
    cnic: { type: String, trim: true },
    address: { type: String, trim: true },
    savedAddresses: { type: [savedAddressSchema], default: [] },
    profilePicture: { type: String, default: '' },
    notificationPreferences: {
      donationUpdates: { type: Boolean, default: true },
      campaignUpdates: { type: Boolean, default: true },
      verificationNotifications: { type: Boolean, default: true },
      storeNotifications: { type: Boolean, default: true },
    },
    identityDocuments: [{ filename: String, url: String, uploadedAt: Date }],
    isVerifiedFundraiser: { type: Boolean, default: false },
    referralCode: { type: String, unique: true, sparse: true },
    referralPrivacy: {
      type: String,
      enum: ['public', 'anonymous'],
      default: 'public',
    },
    activityLog: [
      {
        action: { type: String, required: true },
        details: { type: String, default: '' },
        ip: { type: String, default: '' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

userSchema.pre('validate', function (next) {
  if (!this.fullName && this.name) {
    this.fullName = this.name;
  }
  if (!this.name && this.fullName) {
    this.name = this.fullName;
  }
  next();
});

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  if (!this.password) return false;
  return bcrypt.compare(enteredPassword, this.password);
};

userSchema.methods.toPublicJSON = function () {
  return {
    _id: this._id,
    name: this.name || this.fullName,
    fullName: this.fullName,
    email: this.email,
    phone: this.phone,
    role: this.role,
    status: this.status || 'active',
    organizationId: this.organizationId,
    manufacturerId: this.manufacturerId,
    companyName: this.companyName,
    cnic: this.cnic,
    address: this.address,
    savedAddresses: this.savedAddresses || [],
    profilePicture: this.profilePicture,
    notificationPreferences: this.notificationPreferences || {
      donationUpdates: true,
      campaignUpdates: true,
      verificationNotifications: true,
      storeNotifications: true,
    },
    isVerifiedFundraiser: this.isVerifiedFundraiser,
    referralCode: this.referralCode,
    referralPrivacy: this.referralPrivacy,
    activityLog: this.activityLog || [],
    authProvider: this.authProvider,
    createdAt: this.createdAt,
  };
};

export default mongoose.model('User', userSchema);
