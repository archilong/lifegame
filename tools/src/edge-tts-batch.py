import asyncio
import json
import os
import sys
import edge_tts

CONCURRENCY = 8


async def synth_one(sem: asyncio.Semaphore, item: dict, out_dir: str) -> tuple[str, bool, str]:
    key = item["key"]
    text = item["text"]
    voice = item["voice"]
    rate = item.get("rate", "-4%")
    out_path = os.path.join(out_dir, f"{key}.mp3")

    if os.path.exists(out_path) and os.path.getsize(out_path) > 1000:
        return key, True, "cached"

    async with sem:
        for attempt in range(3):
            try:
                communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
                await communicate.save(out_path)
                if os.path.exists(out_path) and os.path.getsize(out_path) > 500:
                    return key, True, "ok"
            except Exception as exc:
                if attempt == 2:
                    return key, False, str(exc)
                await asyncio.sleep(1.2 * (attempt + 1))
        return key, False, "empty output"


async def main() -> None:
    if len(sys.argv) < 3:
        print("Usage: edge-tts-batch.py <jobs.json> <out_dir>", file=sys.stderr)
        sys.exit(1)

    jobs_path = sys.argv[1]
    out_dir = sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)

    with open(jobs_path, "r", encoding="utf-8") as f:
        jobs = json.load(f)

    sem = asyncio.Semaphore(CONCURRENCY)
    tasks = [synth_one(sem, item, out_dir) for item in jobs]
    results = await asyncio.gather(*tasks)

    ok_count = sum(1 for _, ok, _ in results if ok)
    cached_count = sum(1 for _, ok, status in results if ok and status == "cached")
    failed = [(k, msg) for k, ok, msg in results if not ok]

    print(
        json.dumps(
            {
                "total": len(jobs),
                "ok": ok_count,
                "cached": cached_count,
                "failed": len(failed),
                "sampleErrors": failed[:5],
            },
            ensure_ascii=False,
        )
    )
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
