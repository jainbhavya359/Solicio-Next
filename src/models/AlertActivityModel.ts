import { Schema, model, models } from "mongoose";

// Dashboard preferences and interactions only. No financial records are changed.
const activity = new Schema({
  email: { type: String, required: true },
  key: { type: String, required: true },
  settings: Schema.Types.Mixed,
  signal: Schema.Types.Mixed,
  state: String,
  reason: String,
  until: Date,
  at: { type: Date, required: true },
  followedAt: Date,
});
activity.index({ email: 1, key: 1 }, { unique: true });
activity.index({ email: 1, at: -1 });
export const AlertActivity = models.AlertActivity || model("AlertActivity", activity);
