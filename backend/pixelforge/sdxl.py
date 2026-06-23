from __future__ import annotations

import gc
import random
import uuid
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw

from .config import Settings
from .postprocess import save_asset_versions


class SdxlGenerator:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._pipe: Any | None = None
        self._loaded_key: tuple[str, str, float] | None = None

    def _device_summary(self) -> dict[str, Any]:
        try:
            import torch

            cuda_available = torch.cuda.is_available()
            return {
                "cuda": cuda_available,
                "device": "cuda" if cuda_available else "cpu",
                "gpu_name": torch.cuda.get_device_name(0) if cuda_available else None,
            }
        except Exception:
            return {"cuda": False, "device": "unknown", "gpu_name": None}

    def runtime_status(self) -> dict[str, Any]:
        return {
            **self._device_summary(),
            "loaded_base_model": self._loaded_key[0] if self._loaded_key else None,
            "loaded_lora_model": self._loaded_key[1] if self._loaded_key else None,
            "default_base_model": self.settings.default_base_model,
            "default_lora_model": self.settings.default_lora_model,
            "mock_generation": self.settings.mock_generation,
        }

    def unload(self) -> None:
        self._pipe = None
        self._loaded_key = None
        gc.collect()
        try:
            import torch

            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        except Exception:
            pass

    def _load_pipeline(self, base_model: str, lora_model: str, lora_scale: float) -> Any:
        key = (base_model, lora_model, lora_scale)
        if self._pipe is not None and self._loaded_key == key:
            return self._pipe

        self.unload()

        import torch
        from diffusers import StableDiffusionXLPipeline

        cuda = torch.cuda.is_available()
        dtype = torch.float16 if cuda else torch.float32
        base_path = Path(base_model).expanduser()
        if base_path.is_file():
            pipe = StableDiffusionXLPipeline.from_single_file(
                str(base_path),
                torch_dtype=dtype,
            )
        else:
            load_kwargs: dict[str, Any] = {
                "torch_dtype": dtype,
                "use_safetensors": True,
            }
            if cuda:
                load_kwargs["variant"] = "fp16"

            attempts = [dict(load_kwargs)]
            if "variant" in load_kwargs:
                without_variant = dict(load_kwargs)
                without_variant.pop("variant")
                attempts.append(without_variant)

            without_safetensors = dict(attempts[-1])
            without_safetensors["use_safetensors"] = False
            attempts.append(without_safetensors)

            last_error: Exception | None = None
            for kwargs in attempts:
                try:
                    pipe = StableDiffusionXLPipeline.from_pretrained(base_model, **kwargs)
                    break
                except (OSError, ValueError) as exc:
                    last_error = exc
            else:
                raise RuntimeError(f"無法載入 SDXL 模型：{base_model}") from last_error

        if cuda:
            pipe = pipe.to("cuda")
            pipe.enable_attention_slicing()
        else:
            pipe = pipe.to("cpu")

        if lora_model:
            lora_path = Path(lora_model).expanduser()
            if lora_path.is_file():
                pipe.load_lora_weights(str(lora_path.parent), weight_name=lora_path.name)
            else:
                pipe.load_lora_weights(lora_model)
            if hasattr(pipe, "fuse_lora"):
                pipe.fuse_lora(lora_scale=lora_scale)

        self._pipe = pipe
        self._loaded_key = key
        return pipe

    def _mock_image(self, prompt: str, seed: int | None) -> Image.Image:
        rng = random.Random(seed)
        size = 512
        image = Image.new("RGBA", (size, size), (18, 20, 24, 255))
        draw = ImageDraw.Draw(image)

        cell = 16
        palette = [
            (246, 195, 83, 255),
            (52, 205, 169, 255),
            (238, 82, 83, 255),
            (235, 235, 221, 255),
            (73, 110, 219, 255),
        ]

        for y in range(6, 26):
            for x in range(8, 24):
                if rng.random() > 0.48:
                    draw.rectangle(
                        (x * cell, y * cell, (x + 1) * cell - 2, (y + 1) * cell - 2),
                        fill=rng.choice(palette),
                    )

        draw.rectangle((112, 88, 400, 424), outline=(246, 195, 83, 255), width=8)
        draw.text((128, 438), "PIXELFORGE MOCK", fill=(235, 235, 221, 255))
        draw.text((128, 462), prompt[:42], fill=(52, 205, 169, 255))
        return image

    def generate(
        self,
        prompt: str,
        negative_prompt: str,
        spec: dict[str, Any],
        options: dict[str, Any],
    ) -> dict[str, Any]:
        asset_id = uuid.uuid4().hex[:12]
        seed = options.get("seed")
        seed = int(seed) if seed not in (None, "") else random.randint(1, 2_147_483_647)
        mock = bool(options.get("mock", False) or self.settings.mock_generation)

        if mock:
            image = self._mock_image(prompt, seed)
        else:
            import torch

            base_model = options.get("base_model") or self.settings.default_base_model
            lora_model = options.get("lora_model") or self.settings.default_lora_model
            lora_scale = float(options.get("lora_scale", 0.8))
            pipe = self._load_pipeline(base_model, lora_model, lora_scale)
            device = "cuda" if torch.cuda.is_available() else "cpu"
            generator = torch.Generator(device=device).manual_seed(seed)
            result = pipe(
                prompt=prompt,
                negative_prompt=negative_prompt,
                width=int(options.get("width", 768)),
                height=int(options.get("height", 768)),
                num_inference_steps=int(options.get("steps", 28)),
                guidance_scale=float(options.get("guidance_scale", 7.0)),
                generator=generator,
            )
            image = result.images[0]

        filenames = save_asset_versions(
            image=image,
            output_dir=Path(self.settings.output_dir),
            asset_id=asset_id,
            sprite_size=int(options.get("sprite_size", 64)),
            palette_colors=int(options.get("palette_colors", 32)),
            transparent_background=bool(options.get("transparent_background", False)),
            palette=spec.get("palette") if isinstance(spec.get("palette"), list) else None,
        )

        return {
            "id": asset_id,
            "seed": seed,
            "spec": spec,
            "prompt": prompt,
            "negative_prompt": negative_prompt,
            "mock": mock,
            **filenames,
        }
