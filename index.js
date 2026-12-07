
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return json({
        ok: true,
        service: "ViralAI Studio",
        ai: !!env.AI,
        version: "2.0"
      });
    }

    if (url.pathname === "/api/generate" && request.method === "POST") {
      if (!env.AI) {
        return json({ error: "Le moteur IA n'est pas configuré." }, 503);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Requête invalide." }, 400);
      }

      const idea = String(body.idea || "").trim().slice(0, 1200);
      const style = String(body.style || "Film cinématique").slice(0, 80);
      const lang = String(body.lang || "fr").slice(0, 12);
      const duration = Math.min(180, Math.max(15, Number(body.duration) || 30));

      if (!idea) {
        return json({ error: "Écris une idée avant de générer." }, 400);
      }

      const langName =
        lang === "en" ? "English" :
        lang === "rn" ? "Kirundi" : "French";

      const prompt = `
You are ViralAI Studio, a professional cinematic video director.

Create a complete video production plan.

IDEA: ${idea}
STYLE: ${style}
LANGUAGE: ${langName}
DURATION: ${duration} seconds.

Return ONLY valid JSON with this structure:

{
  "title": "Video title",
  "hook": "Opening sentence",
  "world": {
    "type": "real or fictional",
    "location": "City or location name",
    "country": "Country",
    "environment": "Detailed environment description",
    "architecture": "Buildings and surroundings",
    "weather": "Weather conditions",
    "time": "Time of day",
    "lighting": "Cinematic lighting",
    "ground": "Ground and street details",
    "background": "Background elements"
  },
  "characters": [
    {
      "name": "Character name",
      "age": "Adult age",
      "appearance": "Detailed human appearance",
      "face": "Facial features",
      "hair": "Hair description",
      "clothing": "Clothes",
      "personality": "Personality",
      "voice": "Voice description",
      "emotion": "Initial emotion",
      "body_animation": "Body movement",
      "facial_animation": "Facial expression"
    }
  ],
  "scenes": [
    {
      "narration": "Spoken narration",
      "visual": "Detailed photorealistic 3D scene",
      "camera": "Camera movement",
      "characters_present": ["Character name"],
      "action": "Character action",
      "environment_effects": "Rain, wind, dust or other effects",
      "sound": "Sound effects"
    }
  ],
  "ending": "Ending",
  "music": "Music description",
  "hashtags": ["#ViralAI"]
}

RULES:
- Create 4 to 8 coherent scenes.
- Keep the same character identity and clothing across scenes.
- Characters must be fictional, photorealistic human 3D actors.
- Describe realistic skin, eyes, hair, facial expressions and anatomy.
- Include natural body movement and facial animation.
- Use detailed realistic environments.
- Support real cities and locations worldwide.
- Never claim an invented location is a real place.
- Include cinematic camera directions.
- Keep narration concise.
- Output valid JSON only, without Markdown.
`;

      try {
        const result = await env.AI.run(
          "@cf/meta/llama-3.1-8b-instruct",
          {
            messages: [
              {
                role: "system",
                content: "You are a professional cinematic production AI. Return valid JSON only."
              },
              {
                role: "user",
                content: prompt
              }
            ],
            max_tokens: 2500,
            temperature: 0.7
          }
        );

        const raw = result?.response || "";

        let parsed;

        try {
          const cleaned = raw.replace(/```json|```/g, "").trim();
          const start = cleaned.indexOf("{");
          const end = cleaned.lastIndexOf("}");

          if (start < 0 || end < start) {
            throw new Error("JSON introuvable");
          }

          parsed = JSON.parse(cleaned.slice(start, end + 1));
        } catch {
          return json({
            error: "L'IA n'a pas produit un résultat JSON valide. Réessaie."
          }, 502);
        }

        if (!Array.isArray(parsed.scenes) || !parsed.scenes.length) {
          throw new Error("Aucune scène générée.");
        }

        parsed.scenes = parsed.scenes.slice(0, 8);
        parsed.characters = Array.isArray(parsed.characters)
          ? parsed.characters.slice(0, 8)
          : [];

        return json({
          ok: true,
          project: parsed,
          model: "Llama 3.1 8B",
          duration
        });

      } catch (error) {
        return json({
          error: "Erreur de génération : " +
            String(error.message || error).slice(0, 180)
        }, 502);
      }
    }

    return env.ASSETS.fetch(request);
  }
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}
