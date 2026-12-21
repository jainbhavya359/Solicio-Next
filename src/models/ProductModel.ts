import { Schema, models, model, Types } from "mongoose";

const ProductSchema = new Schema(
  {
    email: { type: String, required: true },

    name: { type: String, required: true },

    unit: {
      type: String,
      required: true,
      immutable: true,
    },
    uqc: { type: String, default: "PCS" }, // NIC 3-letter Unit Quantity Code

    productType: {
      type: String,
      enum: ["simple", "composite"],
      default: "simple",
      index: true,
    },
    isService: { type: Boolean, default: false },
    hsnCode: { type: String, default: "" }, // 4, 6, or 8-digit HSN/SAC code

    /* Simple product stock */
    quantity: { type: Number, default: 0 },
    purchasePrice: { type: Number, default: 0 },
    sellingPrice: { type: Number, default: 0 },
    gstRate: { type: Number, default: 0 },
    cessRate: { type: Number, default: 0 },
    lastSaleAt: { type: Date, default: null },
    lastMovedAt: { type: Date, default: null },

    /* Composite product recipe (BOM) */
    recipe: [
      {
        productId: {
          type: Types.ObjectId,
          ref: "Products",
          required: true,
        },
        productName: String, // denormalized for speed
        unit: String, // ingredient unit
        qtyRequired: {
          type: Number,
          required: true,
          min: 0.0001,
        },
      },
    ],

    /* Costing */
    costingMethod: {
      type: String,
      enum: ["FIFO", "WAVG"],
      default: "FIFO",
    },

    lowStockConfig: {
      minQty: { type: Number, default: 5 },
      warningQty: { type: Number, default: 10 },
    },
  },
  { timestamps: true }
);

ProductSchema.index({ email: 1, name: 1, unit: 1 }, { unique: true });
ProductSchema.index({ email: 1, productType: 1 });

if (process.env.NODE_ENV !== "production" && models.Products) {
  delete models.Products;
}

export const Products =
  models.Products || model("Products", ProductSchema);
