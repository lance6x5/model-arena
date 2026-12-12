import { useId } from 'react';
import { APP_VERSION } from '../lib/feedback.js';

export default function AboutPage({ pricing }) {
  const uid = useId();
  const base = import.meta.env.BASE_URL;
  return (
    <section aria-labelledby={`${uid}-h`} className="prose">
      <h1 id={`${uid}-h`}>About Duelbench</h1>
      <p>
        Duelbench sends one prompt to two to four AI models at the same time and shows the answers side by side, with time to first
        token, total time, input and output tokens, and an estimated cost for each. Judge blind to build your own leaderboard and crosstable.
      </p>

      <h2>How it works</h2>
      <ol>
        <li>Add your own API key for each provider you want to use (Keys &amp; settings).</li>
        <li>Write a prompt (or import one from Promptvault), pick 2–4 contestants, and press <strong>Check &amp; send</strong> (or Ctrl + Enter).</li>
        <li>Check exactly what will be sent, then press Send. Answers stream in, each with its own chess clock and Stop button.</li>
        <li>In blind mode the columns are shuffled and named Model A–D. Record the result (a win or a draw), then the names are revealed.</li>
      </ol>

      <h2>Providers</h2>
      <ul>
        <li>
          <strong>Anthropic</strong> – called directly from your browser with the <code>anthropic-dangerous-direct-browser-access</code>{' '}
          header, which Anthropic requires for browser (CORS) requests.
        </li>
        <li>
          <strong>OpenAI</strong> and <strong>Google Gemini</strong> – both accept browser requests (kept from Promptvault, where they are
          already verified).
        </li>
        <li>
          <strong>OpenRouter</strong> – one key for many models (Llama, Mistral, DeepSeek, Qwen…). OpenRouter reports the cost of each
          request, which Duelbench shows as “reported”.
        </li>
        <li>
          <strong>Custom endpoint</strong> – any OpenAI-compatible base URL. It works only if that server allows browser requests (CORS)
          and the page's security policy allows its address (see Keys &amp; settings).
        </li>
      </ul>

      <h2>Privacy</h2>
      <p>
        Duelbench has no server and no accounts. Your prompts, responses, history and keys stay in this browser. A prompt is sent only
        when you press Send, and only to the providers you chose, each with its own key. The only other outside request is one
        anonymous visit count per browser session (skipped when Do Not Track or Global Privacy Control is on). Feedback links open
        GitHub and contain only the app version and your browser name.
      </p>

      <h2>Numbers and their limits</h2>
      <ul>
        <li>Times are measured in your browser, so they include your network and the provider's queue.</li>
        <li>
          Token counts come from the provider's usage report. When a provider doesn't report them, Duelbench estimates about 4 characters
          per token and marks the number with <strong>~</strong>.
        </li>
        <li>
          Costs use list prices from <a href={`${base}data/pricing.json`}>pricing.json</a>
          {pricing ? ` (last updated ${pricing.lastUpdated})` : ''}. Caching, batch discounts and special tiers are ignored. Prices
          change: always verify with the provider. See the <a href={`${base}cost-calculator/`}>AI API cost calculator</a>.
        </li>
      </ul>

      <h2>More from Silverlight DevTech</h2>
      <ul>
        <li>
          <a href="https://lance6x5.github.io/prompt-library/">Promptvault</a> – a private prompt library with <code>{'{{variables}}'}</code>.
        </li>
        <li>
          <a href="https://lance6x5.github.io/private-file-toolkit/">Fileward</a> – private file tools that run in your browser.
        </li>
        <li>
          <a href="https://lance6x5.github.io/">All apps</a>
        </li>
      </ul>
      <p className="small muted">Duelbench v{APP_VERSION}. Source on <a href="https://github.com/lance6x5/model-arena">GitHub</a>.</p>
    </section>
  );
}
