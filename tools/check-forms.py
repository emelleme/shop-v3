"""Check both Form v1 contracts offline. Run from any directory."""
import json
from pathlib import Path

from jsonschema import Draft202012Validator
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parents[1]
EXAMPLES = ROOT / "examples" / "forms"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


schemas = [read(ROOT / "schemas" / f"form-{name}-v1.schema.json") for name in ("project", "gallery")]
registry = Registry()
for schema in schemas:
    Draft202012Validator.check_schema(schema)
    registry = registry.with_resource(schema["$id"], Resource.from_contents(schema))
project, gallery = [Draft202012Validator(s, registry=registry) for s in schemas]
samples = {p.stem: read(p) for p in EXAMPLES.glob("*.json")}
for key, data in samples.items():
    (gallery if key.endswith(".gallery") else project).validate(data)

families = {samples[k]["formFamily"] for k in ("desktop", "rolling", "walking", "partner", "digital")}
if len(families) != 5:
    raise ValueError("Expected fixtures for five target families")


def reject(validator, data, **changes):
    if validator.is_valid({**data, **changes}):
        raise ValueError(f"Unexpectedly accepted {changes}")


roo = samples["roo-roll"]
project.validate({**roo, "meshRef": "models/study-01.glb", "availability": "prototype"})
project.validate({**samples["walking"], "basePlatform": "Open Duck Mini v2"})
for key in project.schema["required"]:
    reject(project, {k: v for k, v in roo.items() if k != key})
for changes in [
    dict(schemaVersion=2), dict(heartBadgeId="name@example.com"), dict(creatorAttribution=[]),
    dict(basePlatform="Seeed XIAO Robot Board"), dict(foundation="walking"),
    dict(availability="purchase-ready"), dict(sku="roboparty-rp1"), dict(po={"email": "a@b.c"}),
    dict(meshRef="../study.glb"), dict(meshRef="https://example.org/model.glb"),
    dict(personality={"token": "secret"}), dict(prompt="x" * 401)
]:
    reject(project, roo, **changes)
reject(project, samples["digital"], sensorPack="lidar-collar")
reject(project, samples["digital"], availability="prototype")
reject(project, samples["partner"], headType="round-display")
reject(project, samples["walking"], baseLayer="xiao-robot-v1")
reject(project, samples["desktop"], sensorPack="platform-native")

card = samples["rp1.gallery"]
sale = dict(assetReview="cleared", reviewRef="synthetic-test", availability="purchase-ready", sku="roboparty-rp1")
gallery.validate({**card, **sale})
gallery.validate({**card, **sale, "basePlatform": "RoboParty RP1 Pro", "sku": "roboparty-rp1-pro"})
reject(gallery, samples["roo.gallery"], **sale)
reject(gallery, card, assetReview="cleared")
reject(gallery, card, sku="roboparty-rp1")
reject(gallery, card, attribution={})
reject(gallery, card, heartBadgeId="private")
reject(gallery, {**card, **sale}, assetReview="pending")
reject(gallery, {**card, **sale}, sku="roboparty-rp1-pro")
print(f"Passed both schemas, {len(samples)} examples and Form v1 contract checks.")
