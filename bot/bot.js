import dotenv from "dotenv";
import TelegramBot from "node-telegram-bot-api";
import { createClient } from "@supabase/supabase-js";

dotenv.config();

const BOT_TOKEN = process.env.BOT_TOKEN || "";
const SUPABASE_URL = process.env.SUPABASE_URL || "";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

if (!BOT_TOKEN) {
  console.error("❌ Set BOT_TOKEN in bot/.env before running the bot.");
  process.exit(1);
}

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("❌ Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in bot/.env");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const bot = new TelegramBot(BOT_TOKEN, { polling: true });

let cachedButtons = [];
let cachedSettings = null;

const ensureUser = async (msg) => {
  const telegramId = msg.from?.id || msg.chat.id;
  const firstName = msg.from?.first_name || null;
  const username = msg.from?.username || null;
  const language = msg.from?.language_code || "en";

  const { data, error } = await supabase
    .from("bot_users")
    .upsert(
      {
        telegram_id: telegramId,
        first_name: firstName,
        username: username,
        language: language,
      },
      { onConflict: "telegram_id" }
    )
    .select()
    .single();

  if (error) console.error("❌ ensureUser error:", error.message);
  return data;
};

const loadConfig = async () => {
  console.log("📡 Reloading bot config from Supabase...");

  const [buttonsResult, settingsResult] = await Promise.all([
    supabase
      .from("bot_buttons")
      .select("*")
      .eq("is_active", true)
      .order("row_order", { ascending: true })
      .order("position_order", { ascending: true }),
    supabase.from("bot_settings").select("*").eq("id", 1).single(),
  ]);

  if (buttonsResult.error) console.error("❌ Buttons load error:", buttonsResult.error.message);
  if (settingsResult.error) console.error("❌ Settings load error:", settingsResult.error.message);

  cachedButtons = buttonsResult.data || [];
  cachedSettings = settingsResult.data || {
    bot_name: "My Bot",
    welcome_message: "Welcome! Choose an option below:",
    welcome_media_type: "photo",
    welcome_media_url: null,
  };

  console.log(`✅ Loaded ${cachedButtons.length} active buttons`);
  console.log(`✅ Settings loaded for ${cachedSettings.bot_name || "bot"}`);
};

const buildKeyboard = () => {
  const rows = new Map();

  for (const button of cachedButtons) {
    const key = button.row_order;
    if (!rows.has(key)) rows.set(key, []);

    if (button.link_url) {
      rows.get(key).push({ text: button.label, url: button.link_url });
    } else {
      rows.get(key).push({ text: button.label, callback_data: button.callback_data || button.id });
    }
  }

  return [...rows.keys()]
    .sort((a, b) => a - b)
    .map((rowKey) => rows.get(rowKey));
};

const sendMediaMessage = async ({ chatId, text, mediaUrl, mediaType, replyMarkup }) => {
  const options = {
    parse_mode: "HTML",
    reply_markup: replyMarkup,
  };

  if (!mediaUrl) {
    await bot.sendMessage(chatId, text, options);
    return;
  }

  try {
    if (mediaType === "video") {
      await bot.sendVideo(chatId, mediaUrl, { ...options, caption: text });
      return;
    }

    if (mediaType === "animation") {
      await bot.sendAnimation(chatId, mediaUrl, { ...options, caption: text });
      return;
    }

    await bot.sendPhoto(chatId, mediaUrl, { ...options, caption: text });
  } catch (error) {
    console.error("⚠️ Failed to send media, falling back to text:", error.message);
    await bot.sendMessage(chatId, text, options);
  }
};

bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  await ensureUser(msg);

  const keyboard = buildKeyboard();

  await sendMediaMessage({
    chatId,
    text: cachedSettings?.welcome_message || "Welcome!",
    mediaUrl: cachedSettings?.welcome_media_url || null,
    mediaType: cachedSettings?.welcome_media_type || "photo",
    replyMarkup: keyboard.length > 0 ? { inline_keyboard: keyboard } : undefined,
  });
});

bot.onText(/\/reload/, async (msg) => {
  await loadConfig();
  await bot.sendMessage(msg.chat.id, "✅ Bot config reloaded from Supabase");
});

bot.on("callback_query", async (query) => {
  const chatId = query.message?.chat.id;
  const callbackData = query.data;

  if (!chatId || !callbackData) return;

  const button = cachedButtons.find((item) => item.callback_data === callbackData || item.id === callbackData);

  await bot.answerCallbackQuery(query.id);

  if (!button) {
    await bot.sendMessage(chatId, "Unknown button action.");
    return;
  }

  await sendMediaMessage({
    chatId,
    text: button.message_text || `You clicked: ${button.label}`,
    mediaUrl: button.media_url,
    mediaType: button.media_type || "photo",
    replyMarkup: undefined,
  });
});

bot.on("polling_error", (error) => {
  console.error("❌ Polling error:", error.message);
});

const shutdown = async () => {
  console.log("\n🛑 Shutting down bot...");
  await bot.stopPolling();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

(async () => {
  await loadConfig();
  console.log(`🤖 ${cachedSettings?.bot_name || "Bot"} is running with polling`);
})();
