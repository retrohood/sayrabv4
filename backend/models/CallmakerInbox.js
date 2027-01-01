import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema({
  _id:{type:String,required:true},
  name:String,
  nameAt:Date,
  lastAt:{type:Date,required:true},
  lastId:String,
  lastText:String,
  lastType:String,
  lastDirection:String,
  quoteJobId:String,
  quoteAt:Date,
},{versionKey:false});
conversationSchema.index({lastAt:-1,_id:1});

const messageSchema = new mongoose.Schema({
  _id:{type:String,required:true},
  phone:{type:String,required:true},
  direction:{type:String,enum:['in','out'],required:true},
  sentAt:{type:Date,required:true},
  type:{type:String,enum:['text','audio','image','document'],required:true},
  text:String,
  hasAttachment:Boolean,
  filename:String,
  attachmentMime:String,
  attachmentBytes:{type:Buffer,select:false},
},{versionKey:false});
messageSchema.index({phone:1,sentAt:-1,_id:-1});

export const InboxConversation = mongoose.model('CallmakerConversation',conversationSchema);
export const InboxMessage = mongoose.model('CallmakerMessage',messageSchema);
