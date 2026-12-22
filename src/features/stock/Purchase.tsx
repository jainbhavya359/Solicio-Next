"use client";

import TransactionBuilder, {
  type TransactionPrefill,
  type TransactionProduct,
} from "./TransactionBuilder";

export default function Purchase({
  visible,
  embedded = false,
  preSelectedProduct,
  prefill,
  reloadSetter,
  reload,
}: {
  visible?: boolean;
  embedded?: boolean;
  preSelectedProduct?: string | Partial<TransactionProduct>;
  prefill?: TransactionPrefill;
  reloadSetter?: (val: boolean) => void;
  reload?: boolean | number;
}) {
  return (
    <TransactionBuilder
      mode="purchase"
      visible={visible}
      embedded={embedded}
      preSelectedProduct={preSelectedProduct}
      prefill={prefill}
      reloadSetter={reloadSetter}
      reload={reload}
    />
  );
}
