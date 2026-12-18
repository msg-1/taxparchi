import mongoose from 'mongoose';

/** One person's answers for one year. The tax itself is always recomputed from these, never stored. */
const taxReturnSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    year: { type: String, required: true },
    answers: { type: Object, required: true },
    checklistDone: { type: [String], default: [] },
  },
  { timestamps: true }
);
taxReturnSchema.index({ userId: 1, year: 1 }, { unique: true });

/** A question sent to a Chartered Accountant. Published answers also feed the guide for everyone. */
const questionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    askedBy: String,
    year: { type: String, required: true },
    question: { type: String, required: true, maxlength: 1000 },
    situation: { type: String, maxlength: 600, default: '' }, // short summary of the asker's numbers, for the CA
    status: { type: String, enum: ['open', 'answered'], default: 'open', index: true },
    answer: { type: String, maxlength: 4000, default: '' },
    answeredBy: String,
    answeredAt: Date,
    published: { type: Boolean, default: false },
  },
  { timestamps: true }
);

questionSchema.methods.toPublic = function () {
  return {
    id: String(this._id), year: this.year, question: this.question, status: this.status, answer: this.answer,
    answeredBy: this.answeredBy, answeredAt: this.answeredAt, createdAt: this.createdAt,
  };
};

export const TaxReturn = mongoose.model('TaxReturn', taxReturnSchema);
export const Question = mongoose.model('Question', questionSchema);
