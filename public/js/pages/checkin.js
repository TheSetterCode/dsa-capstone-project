import { checkInTicket } from '../api.js';
import { getToken, clearSession } from '../session.js';

const form = document.querySelector('#checkin-form');
const message = document.querySelector('#checkin-message');
const codeInput = document.querySelector('#ticket-code');
const video = document.querySelector('#camera');
let cameraStream;
let scanning = false;

function show(text, error = false) {
  message.textContent = text;
  message.className = error ? 'message message-error' : 'message';
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  try {
    const result = await checkInTicket(values);
    show(`Admitted. Ticket ${result.reference} was checked in at ${result.checkedInAt}.`);
    codeInput.value = '';
  } catch (error) {
    if (error.error?.code === 'UNAUTHENTICATED') { clearSession(); location.replace('/login.html'); return; }
    show(error.error?.message ?? 'Could not check in this ticket.', true);
  }
});

document.querySelector('#scan-button').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
    show('Camera QR scanning is not supported by this browser. Paste the ticket code instead.', true);
    return;
  }
  try {
    if (scanning) { scanning = false; cameraStream?.getTracks().forEach((track) => track.stop()); video.hidden = true; button.textContent = 'Scan with camera'; return; }
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    video.srcObject = cameraStream; video.hidden = false; await video.play();
    const detector = new BarcodeDetector({ formats: ['qr_code'] });
    scanning = true; button.textContent = 'Stop camera';
    const scan = async () => {
      if (!scanning) return;
      try {
        const codes = await detector.detect(video);
        if (codes[0]?.rawValue) { codeInput.value = codes[0].rawValue; scanning = false; cameraStream?.getTracks().forEach((track) => track.stop()); video.hidden = true; button.textContent = 'Scan with camera'; show('Code scanned. Press Check in to validate it.'); return; }
      } catch { /* Continue scanning while frames are available. */ }
      requestAnimationFrame(scan);
    };
    requestAnimationFrame(scan);
  } catch { show('Could not open the camera. Check browser permission or paste the code.', true); }
});

if (!getToken()) location.replace('/login.html');
