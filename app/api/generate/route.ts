export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { prompt, duration } = await req.json();

    const token = process.env.REPLICATE_API_TOKEN;
    if (!token) {
      return Response.json({ error: "API token missing" }, { status: 500 });
    }

    // Start the generation
    const startResponse = await fetch(
      "https://api.replicate.com/v1/predictions",
      {
        method: "POST",
        headers: {
          Authorization: `Token ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          version:
            "671ac645ce5e552cc63a54a2bbff63fcf798043055d2dac5fc9e36a837eedcbc",
          input: {
            prompt: prompt,
            duration: duration || 30,
          },
        }),
      }
    );

    const prediction = await startResponse.json();

    if (prediction.error) {
      return Response.json({ error: prediction.error }, { status: 500 });
    }

    // Poll until it's done
    let result = prediction;
    while (result.status !== "succeeded" && result.status !== "failed") {
      await new Promise((r) => setTimeout(r, 2000));
      const pollResponse = await fetch(
        `https://api.replicate.com/v1/predictions/${result.id}`,
        {
          headers: { Authorization: `Token ${token}` },
        }
      );
      result = await pollResponse.json();
    }

    if (result.status === "failed") {
      return Response.json({ error: "Generation failed" }, { status: 500 });
    }

    return Response.json({ audioUrl: result.output });
  } catch (error) {
    return Response.json({ error: "Something went wrong" }, { status: 500 });
  }
}
