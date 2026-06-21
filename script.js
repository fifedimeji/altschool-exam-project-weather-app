// =====================================================
// DOM ELEMENT REFERENCES
// =====================================================
const searchInput = document.getElementById('search-input');
const searchBtn = document.getElementById('search-btn');
const errorMessage = document.getElementById('error-message');
const loadingMessage = document.getElementById('loading-message');
const heroIcon = document.getElementById('hero-icon');
const cityName = document.getElementById('city-name');
const cityTemperature = document.getElementById('city-temperature');
const description = document.getElementById('description');
const humidityStat = document.getElementById('humidity-stat');
const windStat = document.getElementById('wind-stat');
const uvIndexStat = document.getElementById('uv-index-stat');
const unitToggle = document.getElementById('unit-toggle');

// =====================================================
// APP STATE
// =====================================================
let lastWeatherData = null;  // most recent successful fetch, used by the unit toggle
let lastCityName = "";       // city name tied to lastWeatherData
let lastCountry = "";        // country tied to lastWeatherData
let isCelsius = true;        // current temperature unit
let errorTimeout = null;     // tracks the pending auto-hide timer for the error message

// =====================================================
// UI HELPERS — error, loading, and field resets
// =====================================================

// Displays an error message and automatically hides it after 3 seconds
function showError(message) {
    errorMessage.textContent = message;
    errorMessage.style.display = "block";

    // Cancel any previously scheduled hide so timers don't stack up
    // if the user triggers multiple errors in quick succession
    clearTimeout(errorTimeout);
    errorTimeout = setTimeout(hideError, 3000);
}

// Hides the error message immediately
function hideError() {
    errorMessage.style.display = "none";
}

// Shows the "Loading..." message while a fetch is in progress
function showLoading() {
    loadingMessage.style.display = "block";
}

// Hides the "Loading..." message once a fetch completes
function hideLoading() {
    loadingMessage.style.display = "none";
}

// Empties the search input so it's ready for the next search
function clearFields() {
    searchInput.value = "";
}

// =====================================================
// API CALLS
// =====================================================

// Converts a city name into latitude/longitude using the Open-Meteo Geocoding API
async function getCoordinates(city) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;

    const response = await fetch(url);
    const data = await response.json();

    // An empty or missing results array means the city wasn't found
    if (!data.results || data.results.length === 0) {
        throw new Error("City not found");
    }

    const location = data.results[0];
    return {
        name: location.name,
        country: location.country,
        latitude: location.latitude,
        longitude: location.longitude
    };
}

// Fetches current conditions and the 5-day forecast for a given location
async function getWeather(lat, lon) {
    // "uv_index" is added here to support the UV Index stat in the page's stats row
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,uv_index&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto`;

    const response = await fetch(url);
    const data = await response.json();
    return data;
}

// =====================================================
// WEATHER CODE  AND UV INDEX TRANSLATION
// =====================================================

// Maps a WMO weather code to a readable description and matching icon
function getWeatherDescription(code) {
    if (code === 0) {
        return { description: "Clear sky", icon: "☀️", animationClass: "icon-spin" };
    }
    if (code === 1 || code === 2 || code === 3) {
        return { description: "Partly cloudy", icon: "⛅", animationClass: "icon-drift" };
    }
    if (code === 45 || code === 48) {
        return { description: "Foggy", icon: "🌫️", animationClass: "icon-drift" };
    }
    if (code === 51 || code === 53 || code === 55) {
        return { description: "Drizzle", icon: "🌦️", animationClass: "icon-bounce" };
    }
    if (code === 61 || code === 63 || code === 65) {
        return { description: "Rain", icon: "🌧️", animationClass: "icon-bounce" };
    }
    if (code === 71 || code === 73 || code === 75) {
        return { description: "Snow", icon: "❄️", animationClass: "icon-fall" };
    }
    if (code === 80 || code === 81 || code === 82) {
        return { description: "Rain showers", icon: "🌦️", animationClass: "icon-bounce" };
    }
    if (code === 95) {
        return { description: "Thunderstorm", icon: "⛈️", animationClass: "icon-shake" };
    }
    return { description: "Unknown", icon: "❔", animationClass: "" };
}


// Converts a numeric UV index into a standard category label
function getUVCategory(value) {
    if (value <= 2) {
        return "Low";
    }
    if (value <= 5) {
        return "Moderate";
    }
    if (value <= 7) {
        return "High";
    }
    if (value <= 10) {
        return "Very High";
    }
    return "Extreme";
}

// =====================================================
// DISPLAY FUNCTIONS
// =====================================================

// Renders current weather data into the hero card and stats row
function displayCurrentWeather(data, cityNameValue, country) {
    const weather = getWeatherDescription(data.current.weather_code);

    heroIcon.textContent = weather.icon;

    // Reset any previously applied animation class, then apply the current one
    heroIcon.className = "";
    if (weather.animationClass) {
        heroIcon.classList.add(weather.animationClass);
    }

    cityName.textContent = `${cityNameValue}, ${country}`;

    // Convert to Fahrenheit if the user has toggled units
    let tempValue = data.current.temperature_2m;
    if (!isCelsius) {
        tempValue = (tempValue * 9 / 5) + 32;
    }
    cityTemperature.textContent = `${Math.round(tempValue)}°${isCelsius ? "C" : "F"}`;

    description.textContent = weather.description;
    humidityStat.textContent = `${data.current.relative_humidity_2m}%`;
    windStat.textContent = `${Math.round(data.current.wind_speed_10m)} km/h`;
    uvIndexStat.textContent = getUVCategory(data.current.uv_index);
}

// Renders the 5-day forecast into each forecast card
function displayForecast(daily) {
    const cards = document.querySelectorAll(".forecast-card");

    for (let i = 0; i < cards.length; i++) {
        const card = cards[i];

        // Each lookup is scoped to "card" so every forecast card updates independently
        const dateEl = card.querySelector(".date");
        const iconEl = card.querySelector(".weather-icon");
        const highEl = card.querySelector(".temp-high");
        const lowEl = card.querySelector(".temp-low");

        const dateObj = new Date(daily.time[i]);
        const dayLabel = i === 0
            ? "Today"
            : dateObj.toLocaleDateString("en-US", { weekday: "long" });

        const weather = getWeatherDescription(daily.weather_code[i]);

        dateEl.textContent = dayLabel;
        iconEl.textContent = weather.icon;
        highEl.textContent = `${Math.round(daily.temperature_2m_max[i])}°`;
        lowEl.textContent = `${Math.round(daily.temperature_2m_min[i])}°`;
    }
}

// =====================================================
// SEARCH HISTORY (localStorage)
// =====================================================

// Saves a city to localStorage, keeping only the 5 most recent unique searches
function saveSearchHistory(cityNameValue) {
    let history = JSON.parse(localStorage.getItem("searchHistory")) || [];
    history = history.filter(c => c !== cityNameValue);
    history.unshift(cityNameValue);
    history = history.slice(0, 5);
    localStorage.setItem("searchHistory", JSON.stringify(history));
    renderSearchHistory();
}

// Renders the saved search history as clickable buttons
function renderSearchHistory() {
    const history = JSON.parse(localStorage.getItem("searchHistory")) || [];
    const container = document.getElementById("search-history");
    container.innerHTML = "";

    history.forEach(function (cityNameValue) {
        const btn = document.createElement("button");
        btn.textContent = cityNameValue;
        btn.classList.add("history-btn");
        btn.addEventListener("click", function () {
            searchInput.value = cityNameValue;
            handleSearch();
        });
        container.appendChild(btn);
    });
}

// =====================================================
// MAIN SEARCH HANDLER
// =====================================================

// Runs the full search flow: geocode the city, fetch weather, then display it.
// On failure, the previous successful result stays on screen behind the error message.
async function handleSearch() {
    const city = searchInput.value.trim();
    if (!city) return;

    hideError();
    showLoading();
    clearFields();

    try {
        const location = await getCoordinates(city);
        const weather = await getWeather(location.latitude, location.longitude);

        lastWeatherData = weather;
        lastCityName = location.name;
        lastCountry = location.country;

        displayCurrentWeather(weather, location.name, location.country);
        displayForecast(weather.daily);
        saveSearchHistory(location.name);
    } catch (error) {
        showError(error.message);
    } finally {
        hideLoading();
    }
}

// =====================================================
// GEOLOCATION (bonus feature)
// =====================================================

// On page load, attempts to detect the user's location and show local weather.
// Open-Meteo's API only supports forward geocoding (city name -> coordinates),
// so the city name is shown generically as "Your Location" rather than looked up.
function loadLocalWeather() {
    if (!navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
        async function (position) {
            const lat = position.coords.latitude;
            const lon = position.coords.longitude;
            showLoading();

            try {
                const weather = await getWeather(lat, lon);
                lastWeatherData = weather;
                lastCityName = "Your Location";
                lastCountry = "";

                displayCurrentWeather(weather, "Your Location", "");
                displayForecast(weather.daily);
            } catch (error) {
                showError("Could not load local weather");
            } finally {
                hideLoading();
            }
        },
        function () {
            // Permission denied or unavailable — let the user search manually instead
        }
    );
}

// =====================================================
// EVENT LISTENERS & STARTUP
// =====================================================

searchBtn.addEventListener("click", handleSearch);

searchInput.addEventListener("keypress", function (e) {
    if (e.key === "Enter") handleSearch();
});

// Toggles between Celsius and Fahrenheit without re-fetching data
unitToggle.addEventListener("click", function () {
    isCelsius = !isCelsius;
    if (lastWeatherData) {
        displayCurrentWeather(lastWeatherData, lastCityName, lastCountry);
    }
});

loadLocalWeather();
renderSearchHistory();