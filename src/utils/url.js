export const isValidUrl = (string) => {
  try {
    new URL(string);
    return true;
  } catch (_) {
    return false;
  }
};

export const getUrlPreview = async (url) => {
  try {
    const response = await fetch(`/api/preview?q=${encodeURIComponent(url)}`);
    if (response.status !== 200) return null;
    const data = await response.json();
    return {
      title: data.title,
      description: data.description,
      image: data.image,
      url: data.url,
    };
  } catch (error) {
    console.error('Error fetching URL preview:', error);
    return null;
  }
};
