// script.js

// Functionality for form handling
function handleFormSubmit(event) {
    event.preventDefault();  // Prevent the default form submission
    const formData = new FormData(event.target);
    // Process formData here
    console.log('Form submitted:', Object.fromEntries(formData));
}

document.querySelector('form').addEventListener('submit', handleFormSubmit);

// Functionality for gallery modal
const modal = document.getElementById('gallery-modal');
const images = document.querySelectorAll('.gallery img');

images.forEach((image) => {
    image.addEventListener('click', () => {
        modal.style.display = 'block';
        modal.querySelector('img').src = image.src;
    });
});

modal.addEventListener('click', () => {
    modal.style.display = 'none';
});

// Functionality for smooth scrolling
const scrollLinks = document.querySelectorAll('a[href^="#"]');

scrollLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
        event.preventDefault();
        const targetId = link.getAttribute('href');
        const targetElement = document.querySelector(targetId);
        targetElement.scrollIntoView({ behavior: 'smooth' });
    });
});

// Functionality for button interactions
const buttons = document.querySelectorAll('.btn');

buttons.forEach((button) => {
    button.addEventListener('click', () => {
        button.classList.toggle('active');
        // Additional button interaction logic
    });
});
