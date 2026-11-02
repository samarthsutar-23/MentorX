export function getApiErrorMessage(error, fallback = 'The request could not be completed.') {
  const serverMessage = error?.response?.data?.message;
  if (serverMessage) return serverMessage;
  if (error?.code === 'ERR_NETWORK' || error?.code === 'ECONNREFUSED' || error?.message === 'Network Error' || (error?.request && !error?.response)) {
    return 'MentorX could not reach its API. Check that the backend is running and that VITE_API_URL points to the correct API address.';
  }
  return fallback;
}
