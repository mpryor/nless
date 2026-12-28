// Copy buttons: hidden in the markup, shown only when copying can work.
if (navigator.clipboard) {
  const status = document.querySelector('[data-copied]');
  document.querySelectorAll('[data-copy]').forEach((button) => {
    button.hidden = false;
    button.addEventListener('click', async () => {
      const text = document.getElementById(button.dataset.copy).textContent;
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = 'Copied';
        status.textContent = `Copied: ${text}`;
      } catch {
        button.textContent = 'Failed';
        status.textContent = 'Could not copy. Select the command instead.';
      }
      setTimeout(() => { button.textContent = 'Copy'; }, 1800);
    });
  });
}

// The terminal: a demo, then a shell with nless in it
const root = document.querySelector('[data-terminal]');
if (root && 'WebAssembly' in window) document.fonts.load('16px "JetBrains Mono"').catch(() => {}).then(() => import('./term/terminal.js')).then(({ terminal }) => terminal(root));

// The page carries a count of the stars; GitHub has today's. Without an answer the one in the page stays.
fetch('https://api.github.com/repos/mpryor/nless').then((r) => (r.ok ? r.json() : {})).then(({ stargazers_count: n }) => {
  if (Number.isInteger(n)) document.querySelector('[data-stars]').textContent = n < 1000 ? n : `${(Math.floor(n / 100) / 10).toFixed(1)}k`;
}).catch(() => {});
