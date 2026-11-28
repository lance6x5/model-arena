import FeedbackMenu from './FeedbackMenu.jsx';
import VisitCounter from './VisitCounter.jsx';
import StudioCredit from './StudioCredit.jsx';
import { APP_VERSION } from '../lib/feedback.js';

export default function Footer() {
  return (
    <footer className="app-footer">
      <FeedbackMenu version={APP_VERSION} />
      <p className="small">
        Your prompts, responses and history stay in this browser. A prompt is sent only when you press Send, and only to the AI
        providers you picked, with your own keys. The only other outside request is one anonymous visit count.
      </p>
      <p className="app-version small">Duelbench v{APP_VERSION}</p>
      <VisitCounter />
      <StudioCredit />
    </footer>
  );
}
