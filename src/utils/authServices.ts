import { Amplify } from 'aws-amplify';
import { confirmSignUp, signIn, signUp } from 'aws-amplify/auth';
import { getUserFacingErrorMessage } from './userFacingErrors';

export const hasAmplifyAuthConfig = () => {
  try {
    return Boolean((Amplify.getConfig() as { Auth?: unknown })?.Auth);
  } catch {
    return false;
  }
};

const pendingConfirmations = new Map<string, Promise<any>>();
const pendingSignIns = new Map<string, Promise<any>>();

export const authServices = {
  handleSignIn(input: any) {
    const username = input.username?.trim().toLowerCase();
    const password = input.password;
    const key = `${username}:${password}`;
    const pending = pendingSignIns.get(key);
    if (pending) return pending;

    const request = (async () => {
      if (!hasAmplifyAuthConfig()) {
        throw new Error(
          'Authentication is not configured yet. Please try again later.'
        );
      }
      try {
        return await signIn({ username, password });
      } catch (error: any) {
        const shouldCreateAccount =
          error?.name === 'UserNotFoundException' ||
          error?.name === 'NotAuthorizedException';
        if (!shouldCreateAccount) {
          throw new Error(
            getUserFacingErrorMessage(
              error,
              'Sign-in failed. Please try again.'
            )
          );
        }
        try {
          const defaultNickname = username.split('@')[0] || 'cook';
          const result = await signUp({
            username,
            password,
            options: {
              autoSignIn: true,
              userAttributes: { email: username, nickname: defaultNickname },
            },
          });
          if (result.isSignUpComplete)
            return await signIn({ username, password });
          return {
            isSignedIn: false,
            nextStep: { signInStep: 'CONFIRM_SIGN_UP' },
          };
        } catch (signUpError: any) {
          throw new Error(
            getUserFacingErrorMessage(
              signUpError?.name === 'UsernameExistsException'
                ? error
                : signUpError,
              signUpError?.name === 'UsernameExistsException'
                ? 'Sign-in failed. Please try again.'
                : 'Account creation failed. Please try again.'
            )
          );
        }
      }
    })();
    pendingSignIns.set(key, request);
    void request.then(
      () => pendingSignIns.delete(key),
      () => pendingSignIns.delete(key)
    );
    return request;
  },

  async handleConfirmSignUp(input: any) {
    const username = input.username?.trim().toLowerCase();
    const confirmationCode =
      input.confirmation_code?.trim() ||
      input.confirmationCode?.trim() ||
      input.code?.trim() ||
      '';
    if (!confirmationCode)
      throw new Error('Code is required to confirm sign up');
    const key = `${username}:${confirmationCode}`;
    const pending = pendingConfirmations.get(key);
    if (pending) return pending;
    const request = (async () => {
      try {
        return await confirmSignUp({ username, confirmationCode });
      } catch (error: any) {
        console.error('Cognito confirmSignUp failed', {
          name: error?.name,
          message: error?.message,
          httpStatusCode: error?.metadata?.httpStatusCode,
        });
        throw new Error(
          getUserFacingErrorMessage(
            error,
            'We could not verify your account. Please try again.'
          )
        );
      }
    })();
    pendingConfirmations.set(key, request);
    void request.then(
      () => pendingConfirmations.delete(key),
      () => pendingConfirmations.delete(key)
    );
    return request;
  },
};
