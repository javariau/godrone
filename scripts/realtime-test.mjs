// Tes Realtime WebSocket shim (protokol Phoenix, seperti yang dikirim supabase-js).
import WebSocket from 'ws';

const ws = new WebSocket('ws://127.0.0.1:3000/supabase/realtime/v1/websocket?apikey=local-anon-key&vsn=1.0.0');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function send(msg) {
  ws.send(JSON.stringify(msg));
}

let ref = 1;
function nextRef() {
  return String(ref++);
}

ws.on('open', async () => {
  console.log('WS open');
  // join channel dengan postgres_changes config (persis supabase-js)
  const joinRef = nextRef();
  send({
    topic: 'realtime:public:fleet_drones',
    event: 'phx_join',
    payload: {
      config: {
        broadcast: { ack: false, self: false },
        presence: { key: '' },
        postgres_changes: [{ event: 'UPDATE', schema: 'public', table: 'fleet_drones' }],
      },
    },
    ref: joinRef,
  });
});

let gotReply = false;
let gotChange = false;

ws.on('message', async (raw) => {
  let msg = JSON.parse(raw.toString());
  if (Array.isArray(msg)) {
    // vsn 2.0: [join_ref, ref, topic, event, payload]
    msg = { join_ref: msg[0], ref: msg[1], topic: msg[2], event: msg[3], payload: msg[4] };
  }
  if (msg.event === 'phx_reply' && msg.payload?.status === 'ok') {
    if (msg.payload.response?.postgres_changes) {
      gotReply = true;
      console.log('ok  - join reply dengan postgres_changes binding:', JSON.stringify(msg.payload.response.postgres_changes));
      // trigger update posisi drone via REST (seperti engine)
      const res = await fetch('http://127.0.0.1:3000/supabase/rest/v1/fleet_drones?select=*&limit=1', { headers: { apikey: 'local-anon-key' } });
      const rows = await res.json();
      await fetch(`http://127.0.0.1:3000/supabase/rest/v1/fleet_drones?id=eq.${rows[0].id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', apikey: 'local-anon-key' },
        body: JSON.stringify({ battery: 88 }),
      });
    } else if (msg.ref === '2') {
      // heartbeat reply
    }
  }
  if (msg.event === 'postgres_changes') {
    gotChange = true;
    const p = msg.payload;
    console.log('ok  - postgres_changes diterima:', p.data.table, '| record.battery =', p.data.record?.battery, '| ids:', p.ids);
  }
  if (msg.event === 'heartbeat') {
    send({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: nextRef() });
  }
});

setTimeout(() => {
  if (!gotReply) {
    console.error('FAIL: tidak menerima join reply');
    process.exit(1);
  }
  if (!gotChange) {
    // realtime mungkin datang dari poll diff (1.2s) — beri kesempatan kedua
    setTimeout(() => {
      if (!gotChange) {
        console.error('FAIL: tidak menerima postgres_changes');
        process.exit(1);
      }
      console.log('\nREALTIME LULUS ✅');
      process.exit(0);
    }, 4000);
  } else {
    console.log('\nREALTIME LULUS ✅');
    process.exit(0);
  }
}, 8000);
