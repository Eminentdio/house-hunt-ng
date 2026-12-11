import json
import ssl
import urllib.error
import urllib.parse
import urllib.request

import certifi

from django.conf import settings

AUTOCOMPLETE_URL = "https://places.googleapis.com/v1/places:autocomplete"
DETAILS_URL = "https://places.googleapis.com/v1/places/"
# Listings store the city people search by, which is usually the state name
# Google returns. Abuja is the exception: Google calls that state the FCT.
KNOWN_CITIES = {
    "Lagos",
    "Abuja",
    "Ibadan",
    "Port Harcourt",
    "Kano",
    "Ilorin",
    "Abeokuta",
    "Benin City",
    "Enugu",
    "Kaduna",
}


class PlacesError(Exception):
    def __init__(self, message, status=502):
        super().__init__(message)
        self.message = message
        self.status = status


def autocomplete(query, session_token=""):
    body = {
        "input": query,
        "includedRegionCodes": ["ng"],
        "languageCode": "en",
    }
    token = _session_token(session_token)
    if token:
        body["sessionToken"] = token
    payload = _request("POST", AUTOCOMPLETE_URL, body)
    suggestions = []
    for item in payload.get("suggestions") or []:
        prediction = item.get("placePrediction") or {}
        place_id = prediction.get("placeId") or ""
        label = ((prediction.get("text") or {}).get("text")) or ""
        if place_id and label:
            suggestions.append({"place_id": place_id, "label": label})
    return suggestions


def place_details(place_id, session_token=""):
    if not _valid_place_id(place_id):
        raise PlacesError("Choose an address from the list.", 400)
    query = ""
    token = _session_token(session_token)
    if token:
        query = "?sessionToken=" + urllib.parse.quote(token)
    payload = _request(
        "GET",
        DETAILS_URL + urllib.parse.quote(place_id) + query,
        field_mask="formattedAddress,location,addressComponents",
    )
    return parse_place(payload)


def parse_place(payload):
    components = payload.get("addressComponents") or []
    street_number = _component(components, "street_number")
    route = _component(components, "route")
    neighborhood = _component(components, "neighborhood", "sublocality_level_1", "sublocality")
    locality = _component(components, "locality", "postal_town")
    state = _component(components, "administrative_area_level_1")
    if state == "Federal Capital Territory":
        city = "Abuja"
    elif locality in KNOWN_CITIES:
        city = locality
    elif state in KNOWN_CITIES:
        city = state
    else:
        city = locality or state
    street = " ".join(part for part in (street_number, route) if part)
    formatted = (payload.get("formattedAddress") or "").removesuffix(", Nigeria").strip(" ,")
    location_text = street or neighborhood or formatted
    location = payload.get("location") or {}
    return {
        "location_text": location_text,
        "city": city,
        "area": neighborhood,
        "formatted_address": formatted,
        "lat": location.get("latitude"),
        "lng": location.get("longitude"),
    }


def _component(components, *wanted):
    for name in wanted:
        for item in components:
            if name in item.get("types", []):
                return item.get("longText") or ""
    return ""


def _session_token(value):
    token = (value or "").strip()
    if not token:
        return ""
    if len(token) > 36 or any(char not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-" for char in token):
        raise PlacesError("Address search session is invalid.", 400)
    return token


def _valid_place_id(place_id):
    if not place_id or len(place_id) > 300:
        return False
    return all(char.isalnum() or char in "-_" for char in place_id)


def _request(method, url, body=None, field_mask=""):
    key = settings.GOOGLE_PLACES_API_KEY
    if not key:
        raise PlacesError("Address search needs a Google Places API key.", 503)
    headers = {"X-Goog-Api-Key": key}
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode()
    if field_mask:
        headers["X-Goog-FieldMask"] = field_mask
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        context = ssl.create_default_context(cafile=certifi.where())
        with urllib.request.urlopen(request, timeout=8, context=context) as response:
            raw = response.read().decode() or "{}"
    except urllib.error.HTTPError as exc:
        raise PlacesError("Google Places could not look up that address. Check that Places API (New) is enabled for this key.", 502) from exc
    except urllib.error.URLError as exc:
        raise PlacesError("Address search is unavailable right now.", 502) from exc
    try:
        return json.loads(raw)
    except json.JSONDecodeError as exc:
        raise PlacesError("Address search returned an unexpected response.", 502) from exc
