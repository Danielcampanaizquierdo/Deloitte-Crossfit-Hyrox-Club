"""One-off: lets the club site upload straight to the Backblaze B2 bucket.

The "share with all HTTPS origins" option in the B2 web panel only allows
downloads. Browser uploads (PUT through the S3 API) need a custom CORS rule,
which the panel cannot create, so this sets it through B2's API.

Credentials are asked for when it runs; nothing is stored here. Use the
account's MASTER application key (B2 > Account > Application Keys): a
bucket-limited key cannot change bucket settings. Standard library only.
"""
import base64
import getpass
import json
import urllib.error
import urllib.request


def call(url, body=None, headers=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers or {})
    if data is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req) as res:
            return json.load(res)
    except urllib.error.HTTPError as err:
        raise SystemExit(f"Backblaze respondió {err.code}: {err.read().decode()}")


key_id = input("Master keyID: ").strip()
app_key = getpass.getpass("Master applicationKey (no se ve al escribir): ").strip()
bucket_name = input("Nombre del bucket: ").strip()

basic = base64.b64encode(f"{key_id}:{app_key}".encode()).decode()
auth = call(
    "https://api.backblazeb2.com/b2api/v3/b2_authorize_account",
    headers={"Authorization": f"Basic {basic}"},
)
api = auth["apiInfo"]["storageApi"]["apiUrl"]
headers = {"Authorization": auth["authorizationToken"]}

found = call(
    f"{api}/b2api/v3/b2_list_buckets",
    {"accountId": auth["accountId"], "bucketName": bucket_name},
    headers,
)["buckets"]
if len(found) != 1:
    raise SystemExit(f"No he encontrado el bucket '{bucket_name}'.")

rules = [{
    "corsRuleName": "club-site",
    "allowedOrigins": ["https"],
    "allowedOperations": [
        "s3_put", "s3_get", "s3_head", "s3_delete",
        "b2_download_file_by_name", "b2_download_file_by_id",
    ],
    "allowedHeaders": ["*"],
    "exposeHeaders": ["etag"],
    "maxAgeSeconds": 3600,
}]
updated = call(
    f"{api}/b2api/v3/b2_update_bucket",
    {"accountId": auth["accountId"], "bucketId": found[0]["bucketId"], "corsRules": rules},
    headers,
)
print(f"Hecho. Reglas CORS aplicadas a '{updated['bucketName']}':")
print(json.dumps(updated["corsRules"], indent=2))
print("Los cambios tardan aproximadamente un minuto en aplicarse.")
