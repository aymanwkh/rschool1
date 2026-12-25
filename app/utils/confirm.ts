import { modals } from "@mantine/modals";

export function confirmAction(heading: string, message: string): Promise<boolean> {
  return new Promise((resolve) => {
    modals.openConfirmModal({
      title: heading,
      children: message,
      confirmProps: { color: "red" },
      labels: { confirm: "نعم", cancel: "تراجع" },
      onConfirm: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}
