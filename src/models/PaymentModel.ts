import { Schema, model, models } from "mongoose";

const PaymentSchema = new Schema(
    {
        email: { type: String, required: true }, // Tenant email

        partyName: { type: String, required: true },
        type: {
            type: String,
            enum: ["RECEIVE", "PAY"],
            required: true
        },
        amount: { type: Number, required: true },
        date: { type: Date, required: true },

        notes: { type: String, default: "" },
        voucherNo: { type: String, required: true },

        // Link to source transaction if generated automatically
        sourceTransaction: { type: String, default: "" },

        idempotencyKey: { type: String, default: null },
    },
    { timestamps: true }
);

PaymentSchema.index({ email: 1, date: -1, createdAt: -1 });
PaymentSchema.index({ email: 1, partyName: 1, date: -1 });
PaymentSchema.index({ email: 1, voucherNo: 1 }, { unique: true });
PaymentSchema.index(
    { email: 1, idempotencyKey: 1 },
    {
        unique: true,
        partialFilterExpression: {
            idempotencyKey: { $type: "string" },
        },
    }
);

export const Payment = models.Payment || model("Payment", PaymentSchema);
