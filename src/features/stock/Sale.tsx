"use client";

import TransactionBuilder, { type TransactionProduct } from "./TransactionBuilder";

export default function Sale({
  visible,
  embedded = false,
  preSelectedProduct,
  reloadSetter,
  reload,
}: {
  visible?: boolean;
  embedded?: boolean;
  preSelectedProduct?: string | Partial<TransactionProduct>;
  reloadSetter?: (val: boolean) => void;
  reload?: boolean | number;
}) {
  return (
    <TransactionBuilder
      mode="sale"
      visible={visible}
      embedded={embedded}
      preSelectedProduct={preSelectedProduct}
      reloadSetter={reloadSetter}
      reload={reload}
    />
  );
}
