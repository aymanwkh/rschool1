import { Links, Meta, Outlet, Scripts, ScrollRestoration } from 'react-router';
import { ColorSchemeScript, DirectionProvider, MantineProvider, createTheme } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { ModalsProvider } from '@mantine/modals';
import { I18nextProvider } from 'react-i18next';
import './i18n';
import i18next from 'i18next';
import '@mantine/core/styles.css';
import '@mantine/dates/styles.css';
import '@mantine/notifications/styles.css';

const theme = createTheme({
  fontFamily: 'Tahoma, Arial, sans-serif',
});

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" data-mantine-color-scheme="light">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <ColorSchemeScript />
        <Meta />
        <Links />
      </head>
      <body>
        <DirectionProvider initialDirection="rtl" detectDirection={false}>
          <MantineProvider theme={theme}>
            <I18nextProvider i18n={i18next}>
              <ModalsProvider>
                {children}
              </ModalsProvider>
              <Notifications />
            </I18nextProvider>
          </MantineProvider>
        </DirectionProvider>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}
