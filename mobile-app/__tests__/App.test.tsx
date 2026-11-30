/**
 * End-to-end walkthrough on the JS side: signs in with the demo credentials
 * shown on the login screen and opens every page the account can reach.
 */
import React from 'react';
import { Alert, type AlertButton } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../App';
import { MODULES } from '../src/modules/registry';
import { DEMO_OTP, DEMO_PASSWORD } from '../src/config';

const alertSpy = jest.spyOn(Alert, 'alert');

beforeEach(() => alertSpy.mockClear());

async function pressAlertButton(text: string) {
  await waitFor(() => expect(alertSpy).toHaveBeenCalled());
  const buttons = (alertSpy.mock.calls.at(-1)?.[2] ?? []) as AlertButton[];
  const btn = buttons.find((b) => b.text === text);
  if (!btn) throw new Error(`No "${text}" button in alert ${JSON.stringify(alertSpy.mock.calls.at(-1))}`);
  alertSpy.mockClear();
  await btn.onPress?.();
}

const named = (text: string) => new RegExp(escape(text));
const lastButton = (name: string | RegExp) =>
  screen.getAllByRole('button', { name: typeof name === 'string' ? named(name) : name }).at(-1)!;

async function goBack() {
  await fireEvent.press(lastButton('Go back'));
}

async function fillDemoAccount(label: string) {
  await render(<App />);
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^Use the ${label} demo account`) }));
}

async function passOtp(otp = DEMO_OTP) {
  await fireEvent.changeText(await screen.findByPlaceholderText('••••••'), otp);
  await fireEvent.press(screen.getByRole('button', { name: named('Secure sign in') }));
}

async function signIn(label: string) {
  await fillDemoAccount(label);
  await fireEvent.press(screen.getByRole('button', { name: named('Continue') }));
  await passOtp();
}

describe('login', () => {
  test('shows the demo credentials on the login screen', async () => {
    await render(<App />);
    expect(await screen.findByText(DEMO_PASSWORD)).toBeTruthy();
    expect(screen.getByText(DEMO_OTP)).toBeTruthy();
    expect(screen.getByText('admin@meridian.org')).toBeTruthy();
  });

  test('rejects a wrong password', async () => {
    await fillDemoAccount('Super Admin');
    await fireEvent.changeText(screen.getByPlaceholderText('••••••••'), 'wrong-password');
    await fireEvent.press(screen.getByRole('button', { name: named('Continue') }));
    expect(await screen.findByText('Invalid email or password.')).toBeTruthy();
  });

  test('rejects a wrong OTP', async () => {
    await fillDemoAccount('Super Admin');
    await fireEvent.press(screen.getByRole('button', { name: named('Continue') }));
    await passOtp('000000');
    expect(await screen.findByText(/That code is incorrect/)).toBeTruthy();
  });
});

describe('Super Admin explores every page', () => {
  test('dashboard, all 12 modules (dashboard → list → detail → form), alerts, profile, sign out', async () => {
    await signIn('Super Admin');

    // Leadership Dashboard
    expect(await screen.findByText('Super Admin · Executive snapshot')).toBeTruthy();
    expect(await screen.findByText('Activity — last 14 days')).toBeTruthy();
    expect(screen.getByText('Department health')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: named('View all modules') }));
    expect(await screen.findByText('Super Admin · 12 available')).toBeTruthy();

    for (const mod of MODULES) {
      await fireEvent.press(screen.getByRole('button', { name: `Open ${mod.name}` }));

      // Operational dashboard
      expect(await screen.findByText('Operational dashboard')).toBeTruthy();
      expect(await screen.findByText(mod.kpis[0].label)).toBeTruthy();

      // Record list
      await fireEvent.press(screen.getByRole('button', { name: new RegExp(`All ${mod.recordNounPlural}$`) }));
      const first = mod.records[0];
      const row = await screen.findByRole('button', { name: new RegExp(`^${escape(first.title)}, ${escape(first.code)}`) });

      // Record detail
      await fireEvent.press(row);
      expect(await screen.findByText('History')).toBeTruthy();
      expect(screen.getAllByText(first.title).length).toBeGreaterThan(0);
      await goBack(); // → list
      await goBack(); // → dashboard

      // Create form, where the module has one
      if (mod.create) {
        await fireEvent.press(lastButton(mod.create.label));
        expect(await screen.findByText(new RegExp(`^${escape(mod.create.fields[0].label)}`))).toBeTruthy();
        await goBack();
      }
      await goBack(); // → Modules
      await screen.findByText('Super Admin · 12 available');
    }

    // Alerts tab
    await fireEvent.press(screen.getByRole('button', { name: /Alerts/ }));
    expect(await screen.findByText(/need your attention/)).toBeTruthy();

    // Profile tab → sign out
    await fireEvent.press(screen.getByRole('button', { name: /Profile/ }));
    expect(await screen.findByText('Anita Rao')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: named('Sign out') }));
    await pressAlertButton('Sign out');
    expect(await screen.findByText(DEMO_PASSWORD)).toBeTruthy(); // back on the login screen
  });
});

describe('role-based access', () => {
  test('Site Engineer has no Leadership tab and skips module dashboards', async () => {
    await signIn('Site Engineer');
    expect(await screen.findByText('Site Engineer · 7 available')).toBeTruthy();
    expect(screen.queryByText('Executive snapshot', { exact: false })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: named('Open Helpdesk') }));
    expect(await screen.findByPlaceholderText('Search tickets by name, code or location')).toBeTruthy();
    expect(screen.queryByText('Operational dashboard')).toBeNull();

    const ticket = MODULES.find((m) => m.key === 'helpdesk')!.records[0];
    await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${escape(ticket.title)}`) }));
    expect(await screen.findByRole('button', { name: named('Resolve') })).toBeTruthy();
  });

  test('Leadership gets only the actions its permissions allow', async () => {
    await signIn('Leadership');
    expect(await screen.findByText('Leadership · Executive snapshot')).toBeTruthy();
    await fireEvent.press(await screen.findByRole('button', { name: named('View all modules') }));
    await fireEvent.press(await screen.findByRole('button', { name: named('Open Assets') }));
    await fireEvent.press(await screen.findByRole('button', { name: /All assets$/ }));
    await fireEvent.press(await screen.findByRole('button', { name: /^MRI Scanner 3T/ }));
    // Holds assets.approve but not assets.update / asset_transfers.create / assets.delete.
    expect(await screen.findByRole('button', { name: named('Verify') })).toBeTruthy();
    for (const hidden of ['Edit', 'Transfer', 'Condemn']) {
      expect(screen.queryByRole('button', { name: new RegExp(`${hidden}$`) })).toBeNull();
    }
  });

  test('Viewer must set a new password, then signs in to 3 modules', async () => {
    await fillDemoAccount('Viewer');
    await fireEvent.press(screen.getByRole('button', { name: named('Continue') }));

    expect(await screen.findByText('Set a new password')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('OTP from your email *'), DEMO_OTP);
    await fireEvent.changeText(screen.getByLabelText('New password *'), 'NewPass#2026');
    await fireEvent.changeText(screen.getByLabelText('Confirm new password *'), 'NewPass#2026');
    await fireEvent.press(screen.getByRole('button', { name: named('Change password') }));
    await pressAlertButton('OK');

    await passOtp();
    expect(await screen.findByText('Viewer · 3 available')).toBeTruthy();
  });
});

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
