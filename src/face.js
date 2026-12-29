/** 皮肤头像：一张小圆脸 */
export function face(skin, size = 124) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.scale(size / 100, size / 100);
  const t = document.createElement('canvas'); t.width = 512; t.height = 256; skin.draw(t.getContext('2d'));
  const line = '#' + skin.line.toString(16).padStart(6, '0'), head = '#' + skin.head.toString(16).padStart(6, '0');
  g.strokeStyle = line; g.lineWidth = 5;
  g.beginPath(); g.roundRect(24, 50, 52, 56, 22); g.stroke(); g.save(); g.clip(); g.translate(50, 78); g.rotate(Math.PI / 2); g.drawImage(t, 0, 40, 330, 176, -30, -27, 100, 54); g.restore();
  g.beginPath(); g.ellipse(50, 44, 35, 31, 0, 0, 7); g.stroke(); g.fillStyle = head; g.fill();
  const HAT = { leaf: '#8edc55', koi: '#f2552c', bee: '#33210a', swirl: '#2350b8', curl: '#2c7a34', horn: '#ff8a2a', cube: '#f8d75e', pin: '#d8274a' }[skin.hat]; g.fillStyle = HAT;
  if (skin.hat === 'leaf') for (const s of [1, -1]) { g.beginPath(); g.ellipse(50 + s * 11, 10, 12, 6, s * -0.4, 0, 7); g.fill(); }
  else if (skin.hat === 'horn' || skin.hat === 'bee') for (const s of [1, -1]) { g.beginPath(); g.moveTo(50 + s * 12, 18); g.lineTo(50 + s * 24, 1); g.lineTo(50 + s * 25, 20); g.fill(); }
  else { g.beginPath(); skin.hat === 'cube' ? g.roundRect(41, 3, 17, 17, 4) : g.arc(50, 13, skin.hat === 'koi' ? 10 : 7, 0, 7); g.fill(); }
  for (const s of [1, -1]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(50 + s * 15, 40, 11.5, 0, 7); g.fill(); g.fillStyle = '#14181c'; g.beginPath(); g.arc(50 + s * 14, 41, 7, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(50 + s * 14 + 2.5, 38, 2.4, 0, 7); g.fill(); g.fillStyle = '#ff8a8abb'; g.beginPath(); g.ellipse(50 + s * 24, 55, 5, 3.4, 0, 0, 7); g.fill(); }
  g.strokeStyle = '#14181c'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.arc(50, 53, 6, 0.4, 2.7); g.stroke();
  return c;
}
