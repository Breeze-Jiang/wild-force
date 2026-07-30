const allowedStates = new Set(['welcome', 'answer']);

document.documentElement.dataset.chatPrototype = allowedStates.has(location.hash.slice(1))
  ? location.hash.slice(1)
  : 'welcome';
