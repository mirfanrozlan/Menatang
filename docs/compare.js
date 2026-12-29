const view = document.querySelector('#view');
const slider = document.querySelector('input');
function show(offset) {
  view.selectedIndex = (view.selectedIndex + offset + view.length) % view.length;
  for (const [side, link] of [['before', 'original'], ['after', 'updated']]) {
    const image = document.getElementById(side);
    const option = view.selectedOptions[0];
    image.alt = option.text + ' ' + side + ' the ' + document.body.dataset.phase + ' changes';
    image.src = option.dataset[side] || view.value + '-' + side + '.png';
    document.getElementById(link).href = image.src;
  }
}
document.querySelector('#prev').onclick = () => show(-1);
document.querySelector('#next').onclick = () => show(1);
view.onchange = () => show(0);
slider.oninput = () => slider.parentElement.style.setProperty('--split', slider.value + '%');
slider.oninput();
show(0);
