// Weather Dashboard – mock data, search, animated UI

// ----- Mock Data -----
const weatherData = [
    {
        city: "New York",
        current: {
            temp: 22,
            description: "clear sky",
            icon: "01d",
            humidity: 55,
            wind: 5
        },
        forecast: [
            { day: "Tue", icon: "02d", high: 24, low: 16 },
            { day: "Wed", icon: "04d", high: 20, low: 14 },
            { day: "Thu", icon: "10d", high: 19, low: 13 },
            { day: "Fri", icon: "01d", high: 23, low: 15 },
            { day: "Sat", icon: "03d", high: 21, low: 14 }
        ]
    },
    {
        city: "London",
        current: {
            temp: 15,
            description: "light rain",
            icon: "09d",
            humidity: 78,
            wind: 12
        },
        forecast: [
            { day: "Tue", icon: "09d", high: 16, low: 11 },
            { day: "Wed", icon: "04d", high: 14, low: 9 },
            { day: "Thu", icon: "10d", high: 13, low: 8 },
            { day: "Fri", icon: "01d", high: 15, low: 10 },
            { day: "Sat", icon: "03d", high: 17, low: 12 }
        ]
    },
    {
        city: "Tokyo",
        current: {
            temp: 28,
            description: "few clouds",
            icon: "02d",
            humidity: 68,
            wind: 8
        },
        forecast: [
            { day: "Tue", icon: "02d", high: 30, low: 22 },
            { day: "Wed", icon: "01d", high: 31, low: 23 },
            { day: "Thu", icon: "03d", high: 29, low: 21 },
            { day: "Fri", icon: "04d", high: 27, low: 20 },
            { day: "Sat", icon: "10d", high: 26, low: 19 }
        ]
    },
    {
        city: "Sydney",
        current: {
            temp: 18,
            description: "scattered clouds",
            icon: "03d",
            humidity: 60,
            wind: 10
        },
        forecast: [
            { day: "Tue", icon: "03d", high: 20, low: 14 },
            { day: "Wed", icon: "01d", high: 22, low: 15 },
            { day: "Thu", icon: "02d", high: 21, low: 14 },
            { day: "Fri", icon: "04d", high: 19, low: 13 },
            { day: "Sat", icon: "09d", high: 18, low: 12 }
        ]
    }
];

// ----- Helper: OpenWeather icon URL (mocked) -----
function getIconUrl(iconCode) {
    // Using the official OpenWeather free icons CDN
    return `https://openweathermap.org/img/wn/${iconCode}@2x.png`;
}

// ----- DOM Elements -----
const searchInput = document.getElementById('searchInput');
const currentDiv = document.getElementById('currentWeather');
const forecastDiv = document.getElementById('forecast');

// ----- Initial Load -----
let activeCity = weatherData[0]; // default first city
updateDashboard(activeCity);

// ----- Search handling -----
searchInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
        const query = searchInput.value.trim().toLowerCase();
        const found = weatherData.find(c => c.city.toLowerCase() === query);
        if (found) {
            activeCity = found;
            updateDashboard(activeCity);
        } else {
            alert('City not found in mock data.');
        }
    }
});

// ----- Main UI update -----
function updateDashboard(cityObj) {
    renderCurrent(cityObj.current, cityObj.city);
    renderForecast(cityObj.forecast);
    // Reset animations
    currentDiv.classList.remove('fade-in');
    forecastDiv.classList.remove('fade-in');
    void currentDiv.offsetWidth; // trigger reflow
    void forecastDiv.offsetWidth;
    currentDiv.classList.add('fade-in');
    forecastDiv.classList.add('fade-in');
}

// ----- Render current weather -----
function renderCurrent(current, cityName) {
    const html = `
        <h2 class="city-name">${cityName}</h2>
        <img src="${getIconUrl(current.icon)}" alt="${current.description}" />
        <div class="temp" data-target="${current.temp}">--°C</div>
        <div class="description">${current.description}</div>
        <div class="details">
            <span>💧 ${current.humidity}%</span>
            <span>💨 ${current.wind} km/h</span>
        </div>
    `;
    currentDiv.innerHTML = html;
    animateNumber('.temp', current.temp);
}

// ----- Render 5‑day forecast -----
function renderForecast(forecastArray) {
    const cards = forecastArray.map(day => {
        return `
            <div class="day-card">
                <div class="day-name">${day.day}</div>
                <img src="${getIconUrl(day.icon)}" alt="" />
                <div class="temp-range"><strong>${day.high}°</strong> / ${day.low}°</div>
            </div>
        `;
    }).join('');
    forecastDiv.innerHTML = cards;
}

// ----- Number animation (temperature) -----
function animateNumber(selector, target) {
    const el = document.querySelector(selector);
    const duration = 800; // ms
    const start = 0;
    const startTime = performance.now();
    function step(now) {
        const progress = Math.min((now - startTime) / duration, 1);
        const value = Math.floor(start + (target - start) * progress);
        el.textContent = `${value}°C`;
        if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
}
