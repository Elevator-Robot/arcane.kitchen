import { Amplify } from 'aws-amplify';
import type { AuthenticatorProps } from '@aws-amplify/ui-react';

/** Fictional form transitions only. Never sends credentials or codes to Cognito. */
export function configurePreviewAuth() {
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: 'us-east-1_preview',
        userPoolClientId: 'local-preview',
        loginWith: {
          email: true,
          oauth: {
            domain: 'preview.invalid',
            scopes: ['email', 'openid'],
            redirectSignIn: [location.origin],
            redirectSignOut: [location.origin],
            responseType: 'code',
            providers: ['Google'],
          },
        },
      },
    },
  });
}

const delivery = {
  destination: 'c***@example.test',
  deliveryMedium: 'EMAIL' as const,
  attributeName: 'email' as const,
};

export const previewServices: AuthenticatorProps['services'] = {
  async getCurrentUser() {
    throw new Error('Local preview has no Cognito session.');
  },
  async handleSignIn(input) {
    const username = 'username' in input ? input.username : '';
    if (username.startsWith('error'))
      throw new Error('Sign-in failed. Please check your email and password.');
    return { isSignedIn: false, nextStep: { signInStep: 'CONFIRM_SIGN_UP' } };
  },
  async handleConfirmSignUp() {
    throw new Error(
      'Local preview: no account was created. Use Explore as Rowan to try the member workspace.'
    );
  },
  async handleResendSignUpCode() {
    return delivery;
  },
  async handleForgotPassword() {
    return {
      isPasswordReset: false,
      nextStep: {
        resetPasswordStep: 'CONFIRM_RESET_PASSWORD_WITH_CODE',
        codeDeliveryDetails: delivery,
      },
    };
  },
  async handleForgotPasswordSubmit() {
    throw new Error('Local preview: no password was changed.');
  },
};
