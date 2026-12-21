"use client";

import TransactionBuilder, { type TransactionProduct } from "./TransactionBuilder";

export default function Purchase({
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
      mode="purchase"
      visible={visible}
      embedded={embedded}
      preSelectedProduct={preSelectedProduct}
      reloadSetter={reloadSetter}
      reload={reload}
    />
  );
}
