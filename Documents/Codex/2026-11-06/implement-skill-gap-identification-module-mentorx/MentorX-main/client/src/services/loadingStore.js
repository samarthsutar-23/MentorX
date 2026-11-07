let pending = 0;
const listeners = new Set();

const emit = () => listeners.forEach((listener) => listener(pending));

export const beginRequest = () => {
  pending += 1;
  emit();
};

export const endRequest = () => {
  pending = Math.max(0, pending - 1);
  emit();
};

export const subscribeToRequests = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getPendingRequests = () => pending;
