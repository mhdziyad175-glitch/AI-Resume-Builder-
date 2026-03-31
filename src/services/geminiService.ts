import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export const getAISuggestion = async (prompt: string, context: string) => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `You are an expert resume writer. Based on the following context, provide a professional and concise ${prompt}. 
      Context: ${context}
      Keep it professional, impactful, and tailored for a modern resume.`,
    });
    return response.text || "Failed to generate suggestion.";
  } catch (error) {
    console.error("Gemini AI Error:", error);
    return "Error generating suggestion. Please try again.";
  }
};

export const improveSummary = async (currentSummary: string) => {
  return getAISuggestion("professional summary", currentSummary);
};

export const improveExperience = async (description: string) => {
  return getAISuggestion("experience bullet points", description);
};
