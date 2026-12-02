import axios from 'axios';
import crypto from 'crypto';

const WORKER_API_URL = process.env.WORKER_API_URL || 'https://oafarm.aofarm-tech.workers.dev/api/v1';
const BANK_API = process.env.BANK_API;
const BANK_API_KEY = process.env.BANK_API_KEY;
const BANK_SECRET_KEY = process.env.BANK_SECRET_KEY;

// Log config on startup (without exposing secret values)
console.log('[wallet/generate] Config check:', {
  WORKER_API_URL,
  BANK_API: BANK_API || '❌ NOT SET',
  BANK_API_KEY: BANK_API_KEY ? '✅ SET' : '❌ NOT SET',
  BANK_SECRET_KEY: BANK_SECRET_KEY ? '✅ SET' : '❌ NOT SET',
});

// Generate a unique 12-character reference
function generateUniqueChars() {
  const pool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const result = [];
  while (result.length < 12) {
    const char = pool[Math.floor(Math.random() * pool.length)];
    if (!result.includes(char)) result.push(char);
  }
  return result.join('');
}

// Generate Polaris HMAC signature
function generateSignature(requestRef, clientSecret) {
  const plainText = `${requestRef};${clientSecret}`;
  return crypto.createHash('md5').update(plainText).digest('hex');
}

// Main generate account handler
export const generateWalletAccount = async (req, res) => {
  const { name, email, phone, state, city, amount } = req.body;

  if (!name || !email) {
    return res.status(400).json({ message: 'name and email are required' });
  }

  // Guard: ensure bank env vars are configured
  if (!BANK_API || !BANK_API_KEY || !BANK_SECRET_KEY) {
    console.error('[wallet/generate] Missing env vars:', {
      BANK_API: BANK_API || 'NOT SET',
      BANK_API_KEY: BANK_API_KEY ? 'SET' : 'NOT SET',
      BANK_SECRET_KEY: BANK_SECRET_KEY ? 'SET' : 'NOT SET',
    });
    return res.status(500).json({ 
      message: 'Bank API not configured. Set BANK_API, BANK_API_KEY, BANK_SECRET_KEY in .env' 
    });
  }

  const authHeader = req.headers.authorization;

  try {
    // Step 1: Check if wallet already exists on the worker
    const existingWallet = await axios.get(`${WORKER_API_URL}/wallet`, {
      headers: { Authorization: authHeader },
      validateStatus: () => true,
    });

    if (existingWallet.status === 200 && existingWallet.data?.data?.order_id) {
      const w = existingWallet.data.data;
      return res.status(200).json({
        message: 'Account Generated',
        data: {
          account_number: w.order_id,
          bank_name: w.address,
          account_name: name,
          name, email, phone, state, city, amount
        },
      });
    }

    // Step 2: Call Polaris to open a virtual account
    const ref = generateUniqueChars();
    const words = name.trim().split(' ');
    const surname = words[0];
    const firstname = words.slice(1).join(' ') || surname;
    const signature = generateSignature(ref, BANK_SECRET_KEY);

    const polarisPayload = {
      request_ref: ref,
      request_type: 'open_account',
      auth: {
        type: null,
        secure: null,
        auth_provider: 'PolarisVirtual',
        route_mode: null,
      },
      transaction: {
        mock_mode: 'Live',
        transaction_ref: ref,
        transaction_desc: 'Aofarm wallet account creation',
        transaction_ref_parent: null,
        amount: 0,
        customer: {
          customer_ref: ref,
          firstname,
          surname,
          email,
          mobile_no: phone || '0',
        },
        meta: {
          a_key: 'a_meta_value_1',
          b_key: 'a_meta_value_2',
        },
        details: {
          name_on_account: name,
          middlename: firstname,
          dob: '1996-02-02',
          gender: 'M',
          title: 'Mr',
          address_line_1: state || 'Aofarm',
          address_line_2: city || 'Aofarm',
        },
      },
    };

    console.log(`[POLARIS] Opening account for ${email} ref: ${ref}`);

    const polarisRes = await axios.post(`${BANK_API}/transact`, polarisPayload, {
      headers: {
        Authorization: `Bearer ${BANK_API_KEY}`,
        Signature: signature,
        'Content-Type': 'application/json',
      },
      timeout: 25000,
    });

    if (polarisRes.data.status !== 'Successful') {
      console.error('[POLARIS] Failed:', polarisRes.data);
      return res.status(400).json({ message: polarisRes.data.message || 'Could not create account' });
    }

    const account = polarisRes.data.data.provider_response;

    console.log(`[POLARIS] Account created: ${account.account_number} at ${account.bank_name}`);

    // Step 3: Save account details back to the worker wallet
    const saveRes = await axios.post(
      `${WORKER_API_URL}/wallet`,
      {
        address: account.bank_name,
        order_id: account.account_number,
        state: state || '',
        city: city || '',
        name, email, phone, state, city, amount
      },
      {
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        validateStatus: () => true,
      }
    );

    if (saveRes.status !== 200 && saveRes.status !== 201) {
      console.error('[WORKER] Failed to save wallet:', saveRes.data);
      return res.status(500).json({ message: 'Account created but failed to save to wallet', data: account });
    }

    return res.status(201).json({
      message: 'Account Generated',
      data: {
        account_number: account.account_number,
        bank_name: account.bank_name,
        account_name: name,
      },
    });
  } catch (error) {
    console.error('[generateWalletAccount] Error:', error.message);

    if (error.response) {
      return res.status(error.response.status).json({ message: error.response.data });
    }

    return res.status(500).json({ message: error.message });
  }
};
