// app/utils/notify.ts
import { notifications } from "@mantine/notifications";

export const notify = {
  success: (message: string, title = "نجاح") => {
    notifications.show({
      title,
      message,
      color: "teal",
      autoClose: 4000,
    });
  },

  error: (message: string, title = "خطأ") => {
    notifications.show({
      title,
      message,
      color: "red",
      autoClose: 6000,
    });
  },

  info: (message: string, title = "تنبيه") => {
    notifications.show({
      title,
      message,
      color: "blue",
    });
  },
};
