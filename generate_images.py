#!/usr/bin/env python3
"""
MoldScope Image Generator
Uses Google's Nano Banana Pro (gemini-3-pro-image-preview) to generate
photorealistic product images for the MoldScope landing page.
"""

import os
from pathlib import Path

try:
    from google import genai
    from google.genai import types
except ImportError:
    print("Error: google-genai package not installed.")
    print("Install it with: pip install google-genai")
    exit(1)

try:
    from PIL import Image
except ImportError:
    print("Error: Pillow package not installed.")
    print("Install it with: pip install Pillow")
    exit(1)

# Configuration
API_KEY = os.environ.get("GOOGLE_API_KEY") or os.environ.get("GEMINI_API_KEY")
MODEL = "gemini-3-pro-image-preview"
OUTPUT_DIR = Path(__file__).parent / "images"

# Image prompts
IMAGES = {
    "hero.png": """Photorealistic image of a modern, clean bathroom interior with natural lighting streaming through a window. White tiles, contemporary fixtures, green plants. The kind of home environment where someone might want to test for hidden mold. No people, warm inviting atmosphere. High quality, 4K resolution.""",

    "product-kit.png": """Professional product photography of a home mold testing kit on a clean white surface. The kit includes a white box labeled 'MoldScope', 10 small clear petri dishes arranged neatly, and medical-grade cotton swabs in packaging. Blue and white color scheme, clinical yet approachable appearance. Studio lighting with slight shadow for depth. E-commerce style product shot.""",

    "petri-dish.png": """Close-up photorealistic macro image of a petri dish containing a cultivated mold sample showing visible fungal growth with various colors - some green, some black spots, some white fuzzy areas. Scientific laboratory aesthetic, shallow depth of field, clinical lighting on white surface. The kind of sample someone would photograph for lab analysis.""",

    "lab-analysis.png": """Photorealistic image of a professional female lab technician in a white coat examining petri dish samples at a modern laboratory workstation. Clean laboratory environment with modern equipment visible. The technician appears focused and professional, holding a petri dish up to examine it. Conveys expertise and scientific rigor. Good lighting, professional setting.""",

    "report-mockup.png": """Photorealistic image of a printed mold analysis report document on a clean wooden desk next to an open laptop. The report is a professional document with charts, a pie chart showing species breakdown, risk assessment indicators with green/yellow/red markers, and text sections. Clean, professional document design with MoldScope branding visible. Suggests detailed, actionable scientific results.""",

    "family-home.png": """Photorealistic image of a happy diverse family - two parents and two children aged around 8 and 12 - relaxing together on a comfortable sofa in a bright, clean, modern living room. Natural lighting from large windows, modern furniture, healthy green indoor plants. Everyone is smiling and relaxed. Conveys peace of mind, health, safety and comfort in their home. Warm, positive atmosphere."""
}


def generate_image(client, prompt: str, output_path: Path) -> bool:
    """Generate a single image using Nano Banana Pro."""
    print(f"  Generating: {output_path.name}...")

    try:
        # Use correct config for image generation
        response = client.models.generate_content(
            model=MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_modalities=['TEXT', 'IMAGE']
            )
        )

        # Extract image using the correct method
        if hasattr(response, 'parts'):
            for part in response.parts:
                if hasattr(part, 'inline_data') and part.inline_data is not None:
                    # Use as_image() method to convert to PIL Image
                    image = part.as_image()
                    image.save(str(output_path))
                    print(f"  ✓ Saved: {output_path.name} ({output_path.stat().st_size} bytes)")
                    return True
                elif hasattr(part, 'text') and part.text:
                    print(f"    Text response: {part.text[:100]}...")

        # Alternative: check candidates structure
        if hasattr(response, 'candidates') and response.candidates:
            for candidate in response.candidates:
                if hasattr(candidate, 'content') and candidate.content:
                    for part in candidate.content.parts:
                        if hasattr(part, 'inline_data') and part.inline_data is not None:
                            image = part.as_image()
                            image.save(str(output_path))
                            print(f"  ✓ Saved: {output_path.name} ({output_path.stat().st_size} bytes)")
                            return True

        print(f"  ✗ No image data in response for {output_path.name}")
        return False

    except Exception as e:
        print(f"  ✗ Error generating {output_path.name}: {e}")
        import traceback
        traceback.print_exc()
        return False


def main():
    print("=" * 50)
    print("MoldScope Image Generator")
    print("Using Nano Banana Pro (gemini-3-pro-image-preview)")
    print("=" * 50)

    # Check API key
    if not API_KEY:
        print("\nError: No API key found!")
        print("Set your API key with one of these methods:")
        print("  export GOOGLE_API_KEY='your-api-key'")
        print("  export GEMINI_API_KEY='your-api-key'")
        return

    print(f"\nAPI Key: {API_KEY[:10]}...{API_KEY[-4:]}")
    print(f"Output directory: {OUTPUT_DIR}")

    # Ensure output directory exists
    OUTPUT_DIR.mkdir(exist_ok=True)

    # Initialize client
    print("\nInitializing Gemini client...")
    client = genai.Client(api_key=API_KEY)

    # Generate images
    print(f"\nGenerating {len(IMAGES)} images...\n")

    success_count = 0
    for filename, prompt in IMAGES.items():
        output_path = OUTPUT_DIR / filename
        if generate_image(client, prompt, output_path):
            success_count += 1
        print()

    # Summary
    print("=" * 50)
    print(f"Complete! Generated {success_count}/{len(IMAGES)} images")
    print(f"Images saved to: {OUTPUT_DIR}")
    print("=" * 50)


if __name__ == "__main__":
    main()
