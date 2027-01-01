import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: {type:String,required:true},
  idempotencyKey: {type:String,required:true},
  requestHash: {type:String,required:true},
  status: {type:String,enum:['queued','processing','needs_input','completed','failed'],required:true,default:'queued'},
  fileBytes: {type:Buffer,required:true,select:false},
  mimeType: {type:String,required:true},
  owner: {type:mongoose.Schema.Types.ObjectId,ref:'User'},
  projectId: {type:mongoose.Schema.Types.ObjectId,ref:'Quotation'},
  answers: {type:mongoose.Schema.Types.Mixed,default:()=>({})},
  reviewRequested: {type:Boolean,default:false},
  reviewConfirmed: {type:Boolean,default:false},
  analysis: {type:mongoose.Schema.Types.Mixed},
  missingFields: {type:mongoose.Schema.Types.Mixed,default:()=>[]},
  facts: {type:mongoose.Schema.Types.Mixed},
  quote: {type:mongoose.Schema.Types.Mixed},
  assumptions: {type:[String],default:()=>[]},
  pdf: {type:Buffer,select:false},
  filename: String,
  error: {type:mongoose.Schema.Types.Mixed},
  leaseToken: String,
  leaseUntil: Date,
  attempts: {type:Number,default:0},
  expiresAt: {type:Date,required:true},
},{timestamps:true,versionKey:false,bufferCommands:false});

schema.index({idempotencyKey:1},{unique:true});
schema.index({expiresAt:1},{expireAfterSeconds:0});
schema.index({status:1,leaseUntil:1,createdAt:1});
schema.index({owner:1,status:1,createdAt:-1});
export default mongoose.models.QuotationJob || mongoose.model('QuotationJob',schema);
