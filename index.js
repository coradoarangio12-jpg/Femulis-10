(async () => {
  const { Client, GatewayIntentBits, Events, AttachmentBuilder } = require("discord.js");
  const sharp = require("sharp");
  const axios = require("axios");
  const fs = require("fs");
  const path = require("path");
  const translate = require("google-translate-api-x");
  const config = require("./config.js");

  const boxen = (await import("boxen")).default;
  const gradient = (await import("gradient-string")).default;
  const ora = (await import("ora")).default;
  const figlet = (await import("figlet")).default;

  const spinner = ora({
    text: "Starting welcome bot...",
    spinner: {
      interval: 100,
      frames: ["🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘"],
    },
  }).start();

  const log = (msg, level = "info") => {
    const timestamp = new Date().toLocaleTimeString();
    const colors = {
      info: "\x1b[36m",     // Cyan
      warn: "\x1b[33m",     // Yellow
      error: "\x1b[31m",    // Red
      success: "\x1b[32m",  // Green
    };
    const emoji = {
      info: "📘",
      warn: "⚠️",
      error: "❌",
      success: "✅",
    };

    const color = colors[level] || "\x1b[0m";
    const symbol = emoji[level] || "🔷";

    const content = `${symbol}  ${color}${msg}\x1b[0m\n🕒  ${timestamp}`;

    console.log(
      boxen(content, {
        padding: 1,
        margin: 1,
        borderStyle: "double",
        borderColor: level === "error" ? "red" : level === "warn" ? "yellow" : "cyan",
      })
    );
  };

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildMembers,
    ],
  });

  const welcomeMessages = [
    "Welcome to the server, {user}!",
    "Hey {user}, glad you joined us!",
    "Yay! {user} just joined the party!",
    "What’s up {user}? Welcome aboard!",
    "Everyone, say hi to {user}!",
    "We're excited to meet you, {user}!",
  ];

  client.once("ready", () => {
    spinner.succeed("welcome bot loaded! 🚀");
    console.clear();

    const splash = figlet.textSync("WELCOME BOT", {
      font: "Standard",
      horizontalLayout: "default",
      verticalLayout: "default",
    });

    console.log(gradient.rainbow.multiline(splash));

    const loginBox = boxen(
      `✅ Logged in as ${client.user.tag}`,
      {
        padding: 1,
        margin: 1,
        borderStyle: "round",
        borderColor: "cyan",
      }
    );

    console.log(loginBox);
    log("Bot is up and running", "success");
  });

  async function generateWelcomeImage(member) {
    const width = 1024;
    const height = 450;
    const avatarSize = 250;
    const avatarX = (width - avatarSize) / 2;
    const avatarY = 50;
    const username = member.user.username;

    const systemFonts = [
      "Arial",
      "Verdana",
      "Georgia",
      "Trebuchet MS",
      "Times New Roman",
      "Courier New",
      "Comic Sans MS",
    ];
    const selectedFont = systemFonts[Math.floor(Math.random() * systemFonts.length)];
    log(`🖋️ Using font: ${selectedFont}`, "info");

    const bgPath = path.join(__dirname, "assets", "background.png");
    let background;
    if (fs.existsSync(bgPath)) {
      log("Using background image", "info");
      background = sharp(bgPath).resize(width, height);
    } else {
      log("Using fallback background color", "warn");
      background = sharp({
        create: {
          width,
          height,
          channels: 4,
          background: "#2C2F33",
        },
      });
    }

    const avatarURL = member.user.displayAvatarURL({ extension: "png", size: 256 });
    const avatarRes = await axios.get(avatarURL, { responseType: "arraybuffer" });
    const avatarBuffer = Buffer.from(avatarRes.data);

    const circleMask = Buffer.from(`
      <svg width="${avatarSize}" height="${avatarSize}" xmlns="http://www.w3.org/2000/svg">
        <circle cx="${avatarSize / 2}" cy="${avatarSize / 2}" r="${avatarSize / 2}" fill="white"/>
      </svg>
    `);

    const circularAvatar = await sharp(avatarBuffer)
      .resize(avatarSize, avatarSize)
      .composite([{ input: circleMask, blend: "dest-in" }])
      .png()
      .toBuffer();

    const textSVG = Buffer.from(`
      <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
        <style>
          .main {
            font-family: '${selectedFont}', sans-serif;
            text-anchor: middle;
            dominant-baseline: middle;
          }
          .shadow { fill: black; opacity: 0.5; }
          .white { fill: white; }
        </style>

        <text x="50%" y="${avatarY + avatarSize + 60}" font-size="60" class="main shadow">Welcome!</text>
        <text x="50%" y="${avatarY + avatarSize + 58}" font-size="60" class="main white">Welcome!</text>

        <text x="50%" y="${avatarY + avatarSize + 115}" font-size="30" class="main shadow">${username}</text>
        <text x="50%" y="${avatarY + avatarSize + 113}" font-size="30" class="main white">${username}</text>
      </svg>
    `);

    const finalBuffer = await background
      .composite([
        { input: circularAvatar, top: avatarY, left: avatarX },
        { input: textSVG },
      ])
      .png()
      .toBuffer();

    return new AttachmentBuilder(finalBuffer, { name: "welcome.png" });
  }

  async function sendWelcome(member, channel) {
    let finalMessage = welcomeMessages[Math.floor(Math.random() * welcomeMessages.length)]
      .replace("{user}", `<@${member.id}>`);

    try {
      const detection = await translate(member.user.username, { to: "en" });
      const lang = detection.from.language.iso;

      if (lang !== "en") {
        const translated = await translate(finalMessage, { to: lang });
        finalMessage = translated.text;
        log(`🌍 Translated message to "${lang}"`, "info");
      }
    } catch (e) {
      log(`Translation failed: ${e.message}`, "warn");
    }

    try {
      const image = await generateWelcomeImage(member);
      await channel.send({ content: finalMessage, files: [image] });
      log(`🎉 Sent welcome image for ${member.user.tag}`, "success");
    } catch (err) {
      log(`Image generation failed: ${err.message}`, "error");
      await channel.send(finalMessage);
    }
  }

  client.on(Events.GuildMemberAdd, async (member) => {
    const guild = member.guild;
    let channel = guild.channels.cache.get(config.CHANNEL_ID);

    if (!channel || !channel.isTextBased() || !channel.permissionsFor(guild.members.me).has("SendMessages")) {
      channel = guild.channels.cache.find(c =>
        c.isTextBased() && c.permissionsFor(guild.members.me).has("SendMessages")
      );
    }

    if (channel) {
      log(`📥 New member joined: ${member.user.tag}`, "info");
      await sendWelcome(member, channel);
    } else {
      log("❌ No valid channel to send welcome message", "error");
    }
  });

  client.on(Events.MessageCreate, async (msg) => {
    if (msg.author.bot) return;
    if (msg.content === "!testwelcome" && msg.member) {
      log(`🧪 Test welcome triggered by ${msg.author.tag}`, "info");
      await sendWelcome(msg.member, msg.channel);
    }
  });

  client.login(config.TOKEN);
})();
